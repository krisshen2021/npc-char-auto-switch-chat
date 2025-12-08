import {
    characters, event_types, eventSource, saveSettingsDebounced, this_chid,
    system_message_types, chat,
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

        eventSource.on(event_types.CHAT_CHANGED, onChatChanged);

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

    let lastNonUserMessage = null;
    for (let i = chat.length - 2; i >= 0; i--) {
        const msg = chat[i];
        // A character message is not from the user.
        // It also shouldn't be a pure system message (like from an extension), but narrator messages are fine.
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

        isProcessingNPCReply = true;
        abort(true); // This is the key part: we tell SillyTavern to stop its own generation.

        try {
            const userMessageText = userMessage.mes;
            const npcName = lastNonUserMessage.name;

            console.log(`[${extensionName}] Executing NPC reply pipeline for: ${npcName}`);

            // Only add the instruction, not the user message (which is already in context)
            // The pipeline is simplified as the output of /gen is automatically passed to /sendas.
            const slashCommand = `/gen lock=on ${JSON.stringify('[只以'+npcName+'的第一人称视角进行回应:]')} | /sendas name="${npcName}"`;

            console.log(`[${extensionName}] Executing command: ${slashCommand}`);

            await executeSlashCommandsWithOptions(slashCommand);

            console.log(`[${extensionName}] NPC reply pipeline completed successfully`);
        } catch (error) {
            console.error(`[${extensionName}] Error executing NPC reply pipeline:`, error);
            // We can't let the original generation proceed as we've already aborted it.
        } finally {
            isProcessingNPCReply = false;
        }
        return;
    }

    console.log(`[${extensionName}] Condition not met. Letting default generation proceed.`);
    return;
}
