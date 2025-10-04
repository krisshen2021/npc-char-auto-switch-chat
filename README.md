# NPC Character Auto Switch Chat

A SillyTavern extension that automatically switches character responses when the last message in the chat is from an NPC (Non-Player Character).

## 🌟 Features

- **Automatic Character Switching**: When the last non-user message is from an NPC character different from the currently selected character, the extension automatically switches to that NPC for the next response
- **Smart Message Detection**: Intelligently identifies NPC messages while filtering out system messages
- **Seamless Integration**: Uses SillyTavern's generate interceptor mechanism for smooth operation
- **Easy Toggle**: Simple checkbox to enable/disable the functionality
- **First-Person Perspective**: Automatically generates responses from the NPC's first-person perspective

## 📋 Requirements

- SillyTavern (latest version recommended)
- The extension uses the `/gen` and `/sendas` slash commands

## 🔧 Installation

1. Copy the entire `npc-char-auto-switch-chat` folder to your SillyTavern extensions directory:
   ```
   SillyTavern/public/scripts/extensions/third-party/
   ```

2. Restart SillyTavern or reload the page

3. The extension will automatically load and appear in the Extensions settings panel

## 💡 Usage

1. Navigate to **Extensions** in SillyTavern's settings
2. Find **[Muffin] NPC Character Auto Switch** section
3. Check the **Enable NPC Character Auto Switch** checkbox to activate the extension
4. During a chat, when you reply to an NPC character's message, the extension will automatically:
   - Detect that the last message was from an NPC
   - Switch the generation to that NPC character
   - Generate a response from that NPC's perspective

### How It Works

The extension intercepts the generation process and checks:
- If the last message is from a user
- If the previous non-user message is from a character different from the currently selected one
- If those conditions are met, it cancels the default generation and creates a new one from the NPC's perspective

## ⚙️ Technical Details

- **Extension Name**: `npc-char-auto-switch-chat`
- **Version**: 1.0.0
- **Author**: Kris
- **Type**: Generate Interceptor Extension

### Limitations

- Only works in single character chats (not group chats)
- Requires at least 2 messages in the chat history
- Does not interfere with impersonate, continue, or other special generation types

## 🐛 Troubleshooting

If the extension isn't working:

1. Check the browser console (F12) for `[npc-char-auto-switch-chat]` log messages
2. Ensure the extension is enabled in settings
3. Verify you're in a single character chat (not a group chat)
4. Make sure the previous message is from a different character than the currently selected one

## 📝 Changelog

### Version 1.0.0
- Initial release
- Basic automatic character switching functionality
- Settings UI for enabling/disabling

## 🤝 Contributing

Contributions are welcome! Feel free to:
- Report bugs
- Suggest new features
- Submit pull requests

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👤 Author

**Kris**

## 🙏 Acknowledgments

- SillyTavern development team for the extensible architecture
- The SillyTavern community for inspiration and support

---

**Note**: This is a third-party extension and is not officially maintained by the SillyTavern team.
