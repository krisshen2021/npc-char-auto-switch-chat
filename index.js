import {
    characters, event_types, eventSource, saveSettingsDebounced, this_chid,
    system_message_types, chat, name1
} from '../../../../script.js';
import {
    extension_settings,
    renderExtensionTemplateAsync
} from '../../../extensions.js';
import { selected_group } from '../../../group-chats.js';
import { executeSlashCommandsWithOptions } from '../../../slash-commands.js';

const extensionName = 'npc-char-auto-switch-chat';

// Extension settings
const defaultSettings = {
    enabled: true,
};

let isProcessingNPCReply = false;
let currentNpcChainDepth = 0;
const MAX_PASSIVE_DEPTH = 3; // 对话链最大深度
let selectedAutocompleteIndex = -1; // Track selected item for keyboard navigation

// Load settings
function initSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    if (Object.keys(extension_settings[extensionName]).length === 0) {
        Object.assign(extension_settings[extensionName], defaultSettings);
    }
}

function updateSettingsUI() {
    const enabledElement = $('#npc_auto_switch_enabled');
    if (enabledElement.length > 0) {
        enabledElement.prop('checked', extension_settings[extensionName].enabled);
    }
}

function onEnabledInput() {
    extension_settings[extensionName].enabled = $('#npc_auto_switch_enabled').prop('checked');
    saveSettingsDebounced();
}

function onChatChanged() {
    isProcessingNPCReply = false;
    hideAutocomplete();
}

function handleAtCommandSearch(event) {
    const textarea = $(event.target);
    const text = textarea.val();
    const cursorPos = textarea.prop('selectionStart');

    const textBeforeCursor = text.substring(0, cursorPos);
    const match = textBeforeCursor.match(/@(\w*)$/);

    if (match) {
        const searchTerm = match[1];
        const filteredCharacters = Object.values(characters).filter(ch =>
            ch.name.toLowerCase().includes(searchTerm.toLowerCase())
        );

        if (filteredCharacters.length > 0) {
            showAutocomplete(filteredCharacters, textarea);
        } else {
            hideAutocomplete();
        }
    } else {
        hideAutocomplete();
    }
}

function showAutocomplete(characters, textarea) {
    const popup = $('#npc-autocomplete-popup');
    popup.empty();
    selectedAutocompleteIndex = -1; // Reset selection when showing new list

    characters.forEach((char, index) => {
        const item = $(`<div class="autocomplete-item" data-name="${char.name}">${char.name}</div>`);
        item.on('mouseenter', function() {
            popup.find('.autocomplete-item').removeClass('selected');
            $(this).addClass('selected');
            selectedAutocompleteIndex = index;
        });
        popup.append(item);
    });

    const rect = textarea.get(0).getBoundingClientRect();
    popup.css({
        top: `${rect.top - popup.outerHeight() - 5}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
    });

    popup.show();
}

function hideAutocomplete() {
    $('#npc-autocomplete-popup').hide();
    selectedAutocompleteIndex = -1; // Reset selection when hiding
}

jQuery(async () => {
    // Initialize settings data
    initSettings();

    try {
        // Load and add settings UI
        const settingsHtml = $(await renderExtensionTemplateAsync(`third-party/${extensionName}`, 'settings'));
        $('#extensions_settings').append(settingsHtml); // Append to the settings container
        updateSettingsUI();
        $('#npc_auto_switch_enabled').on('input', onEnabledInput); // Register event listeners

        // Create and append the autocomplete popup
        const autocompletePopup = '<div id="npc-autocomplete-popup"></div>';
        $('body').append(autocompletePopup);

        // Bind the input handler for the autocomplete feature
        $('#send_textarea').on('input', handleAtCommandSearch);

        // Handle keyboard navigation for autocomplete
        $('#send_textarea').on('keydown', function(event) {
            const popup = $('#npc-autocomplete-popup');
            if (popup.is(':visible')) {
                const items = popup.find('.autocomplete-item');
                if (items.length > 0) {
                    if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        selectedAutocompleteIndex = (selectedAutocompleteIndex + 1) % items.length;
                        items.removeClass('selected');
                        items.eq(selectedAutocompleteIndex).addClass('selected');
                        items.eq(selectedAutocompleteIndex)[0].scrollIntoView({ block: 'nearest' });
                    } else if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        selectedAutocompleteIndex = (selectedAutocompleteIndex - 1 + items.length) % items.length;
                        items.removeClass('selected');
                        items.eq(selectedAutocompleteIndex).addClass('selected');
                        items.eq(selectedAutocompleteIndex)[0].scrollIntoView({ block: 'nearest' });
                    } else if (event.key === 'Enter') {
                        event.preventDefault();
                        event.stopImmediatePropagation();
                        if (selectedAutocompleteIndex !== -1) {
                            items.eq(selectedAutocompleteIndex).trigger('click');
                        }
                    }
                }
            }
        });

        // Handle item selection from the autocomplete popup
        $('#npc-autocomplete-popup').on('click', '.autocomplete-item', function() {
            const charName = $(this).data('name');
            const textarea = $('#send_textarea');
            const text = textarea.val();
            const cursorPos = textarea.prop('selectionStart');
            const textBeforeCursor = text.substring(0, cursorPos);

            const newText = textBeforeCursor.replace(/@(\w*)$/, `@${charName}{}`);
            const remainingText = text.substring(cursorPos);

            textarea.val(newText + remainingText);
            textarea.prop('selectionStart', newText.length - 1);
            textarea.prop('selectionEnd', newText.length - 1);

            hideAutocomplete();
            textarea.focus();
        });

        // Hide popup on outside click or Escape key
        $(document).on('click', function(event) {
            if (!$(event.target).closest('#npc-autocomplete-popup, #send_textarea').length) {
                hideAutocomplete();
            }
        });

        $(document).on('keydown', function(event) {
            if (event.key === 'Escape') {
                hideAutocomplete();
            }
        });

        eventSource.on(event_types.CHAT_CHANGED, onChatChanged);
        eventSource.on(event_types.MESSAGE_RECEIVED, handlePassiveTrigger);

        // Expose the interceptor to the global scope so SillyTavern can find it
        window.npcCharAutoSwitchInterceptor = npcCharAutoSwitchInterceptor;

        console.log(`[${extensionName}] Extension loaded and initialized successfully`);
    } catch (error) {
        console.error(`[${extensionName}] Failed to initialize extension:`, error);
    }
});

function getCurrentCharacterInfo() {
    if (this_chid === undefined || !characters[this_chid]) {
        return null;
    }

    return {
        name: characters[this_chid].name,
        avatar: characters[this_chid].avatar,
    };
}

async function handlePassiveTrigger(messageId) {
    console.log(`[${extensionName}] EVENT TRIGGERED: handlePassiveTrigger called with ID:`, messageId);
    setTimeout(async () => {
        const numericMessageId = typeof messageId === 'string' ? parseInt(messageId, 10) : messageId;
        if (typeof numericMessageId !== 'number' || isNaN(numericMessageId)) {
            console.log(`[${extensionName}] handlePassiveTrigger received an invalid message ID.`, messageId);
            return;
        }

        const message = chat[numericMessageId];

        // 确保 message 和 message.mes 存在
        if (!message || !message.mes) {
            console.log(`[${extensionName}] handlePassiveTrigger could not find a valid message for ID ${numericMessageId}.`, message);
            return;
        }

        console.log(`[${extensionName}] handlePassiveTrigger processing message from "${message.name}":`, message.mes);

        const settings = extension_settings[extensionName];

        // 安全检查 (Guards)
        if (!settings.enabled || message.is_user ) {
            console.log(`[${extensionName}] Aborting passive trigger: either disabled, user message, or already processing. the message.is_user is ${message.is_user}`);
            return;
        }
        if (currentNpcChainDepth >= MAX_PASSIVE_DEPTH) {
            console.warn(`[${extensionName}] Max passive chain depth (${MAX_PASSIVE_DEPTH}) reached. Aborting further auto-replies.`);
            return;
        }

        // 填充指令池 (npcReplyPool)
        const commandRegex = /@(.*?)\{(.*?)\}/gs;
        const matches = [...message.mes.matchAll(commandRegex)];
        console.log(`[${extensionName}] Raw matches from message:`, matches); // 添加日志

        if (matches.length === 0) {
            console.log(`[${extensionName}] No @Character{} commands found in message. Aborting passive trigger.`);
            return;
        }

        const npcReplyPool = matches.map(match => match[1].trim());

        // 异步并行处理
        isProcessingNPCReply = true;
        currentNpcChainDepth++;
        console.log(`[${extensionName}] Passive trigger activated. Chain depth: ${currentNpcChainDepth}. Pool:`, npcReplyPool);

        try {
            await Promise.all(npcReplyPool.map(targetName => MakeNpcReply(targetName)));
        } catch (error) {
            console.error(`[${extensionName}] Error during parallel NPC reply processing:`, error);
        } finally {
            isProcessingNPCReply = false;
        }
    }, 100); // 100ms delay
}

async function MakeNpcReply(targetCharName) {
    const targetCharacter = Object.values(characters).find(ch => ch.name === targetCharName);
    if (!targetCharacter) {
        console.error(`[${extensionName}] Target character '${targetCharName}' not found.`);
        return;
    }

    // Phase 2.2: Add "Dramatis Personae"
    const recentMessagesForChars = chat.slice(-20);
    const presentCharNames = new Set();
    recentMessagesForChars.forEach(msg => {
        if (msg.name && !msg.is_user) {
            presentCharNames.add(msg.name);
        }
    });
    const currentCharInfo = getCurrentCharacterInfo();
    if (currentCharInfo) presentCharNames.add(currentCharInfo.name);

    let dramatisPersonae = '[Dramatis Personae (当前场景中，已出场人物简介)]\n';
    presentCharNames.forEach(name => {
        const char = Object.values(characters).find(ch => ch.name === name);
        if (char && char.data.description) {
            dramatisPersonae += `- ${name}: ${char.data.description.replace(/\n/g, ' ')}\n\n`;
        }
    });

    // Phase 2.1: Add "Recent Dialogue History"
    const historyMessages = chat.slice(-15);
    const dialogueHistory = historyMessages
        // .filter(msg => msg.mes !== userMessage.mes) // Exclude the command message itself
        .map(msg => {
            const name = msg.is_user ? name1 : msg.name;
            return `${name}: '${msg.mes.replace(/'/g, "'")}'`;
        }).join('\n');
    const historySection = `[Recent Dialogue History (当前场景中各角色与用户${name1}之间最近的对话历史)]\n${dialogueHistory}`;

    // Build the final prompt
    const systemPrompt = targetCharacter.data.system_prompt || '';
    const description = targetCharacter.data.description || '';

    const finalSystemPrompt = `
${systemPrompt}
---
你是${targetCharName},以下是你的角色描述：
${description}
---
[当前情境]

${dramatisPersonae}

${historySection}
`;
    const finalPrompt = `
---
以符合场景逻辑的方式，以${targetCharName}的第一人称视角回应当前场景对话历史中最新的一条消息,
Reply in Chinese:
        `;
    console.log(`[${extensionName}] Final instruction for ${targetCharName}:`, finalSystemPrompt + finalPrompt);
    const slashCommand = `/echo timeout=5000 Waiting Reply From ${targetCharName} || /genraw lock=off system=${JSON.stringify(finalSystemPrompt)} ${JSON.stringify(finalPrompt)} | /sendas name="${targetCharName}"`;
    console.log(`[${extensionName}] Executing command for ${targetCharName}`);
    await executeSlashCommandsWithOptions(slashCommand);
}

async function npcCharAutoSwitchInterceptor(chat, max_context, abort, type) {
    console.log(`[${extensionName}] Interceptor triggered with type: ${type}`);
    const settings = extension_settings[extensionName];

    // The extension should only run for normal user-initiated generations or regenerations.
    if (type !== 'normal' && type !== 'regenerate' && type !== undefined && type !== 'quiet') {
        console.log(`[${extensionName}] Aborting: Generation type is not 'normal', 'regenerate', or 'quiet' (is '${type}').`);
        return;
    }

    if (!settings.enabled) {
        console.log(`[${extensionName}] Aborting: Extension is disabled in settings.`);
        return;
    }

    if (isProcessingNPCReply) {
        console.log(`[${extensionName}] Aborting: Already processing an NPC reply.`);
        return true; // continue generation
    }

    if (selected_group) {
        console.log(`[${extensionName}] Aborting: Group chat is active.`);
        return;
    }

    if (!chat || chat.length < 2) {
        console.log(`[${extensionName}] Aborting: Not enough messages in chat. Need at least 2, have ${chat?.length ?? 0}.`);
        return;
    }

    const userMessage = chat[chat.length - 1];
    if (!userMessage || !userMessage.is_user) {
        console.log(`[${extensionName}] Aborting: Last message is not a user message.`);
        return;
    }

    currentNpcChainDepth = 0; // Reset chain on new user input

    const commandRegex = /@(.*?)\{(.*?)\}/gs;
    const userCommandMatches = [...userMessage.mes.matchAll(commandRegex)];

    if (userCommandMatches.length > 0) {
        abort(true); // Stop SillyTavern's default generation flow immediately.
        isProcessingNPCReply = true;

        try {
            const userNpcReplyPool = userCommandMatches.map(match => match[1].trim());
            console.log(`[${extensionName}] User command detected. Pool:`, userNpcReplyPool);
            await Promise.all(userNpcReplyPool.map(targetName => MakeNpcReply(targetName)));
        } catch (error) {
            console.error(`[${extensionName}] Error during dynamic character invocation from user command:`, error);
        } finally {
            isProcessingNPCReply = false;
        }
        return;
    }

    let lastNonUserMessage = null;
    for (let i = chat.length - 2; i >= 0; i--) {
        const msg = chat[i];
        if (!msg.is_user && (!msg.is_system || msg.extra?.type === system_message_types.NARRATOR)) {
            lastNonUserMessage = msg;
            break;
        }
    }

    const currentChar = getCurrentCharacterInfo();

    if (!currentChar) {
        console.log(`[${extensionName}] Aborting: No current character is selected.`);
        return;
    }

    if (!lastNonUserMessage) {
        console.log(`[${extensionName}] Aborting: No previous character message found.`);
        return;
    }

    if (lastNonUserMessage.name !== currentChar.name) {
        console.log(`[${extensionName}] Last message was from NPC: ${lastNonUserMessage.name}, intercepting generation`);


        abort(true); // This is the key part: we tell SillyTavern to stop its own generation.
        isProcessingNPCReply = true;
        try {
            const targetCharName = lastNonUserMessage.name;
            await MakeNpcReply(targetCharName);
            console.log(`[${extensionName}] NPC reply pipeline completed successfully`);
        } catch (error) {
            console.error(`[${extensionName}] Error executing NPC reply pipeline:`, error);
        } finally {
            isProcessingNPCReply = false;
        }
        return;
    }

    console.log(`[${extensionName}] Condition not met. Letting default generation proceed.`);
    return;
}
