# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Running the Application
- `npm start` - Start the Electron application in production mode
- `npm run dev` - Start in development mode with GPU sandbox disabled
- `npm run build` - Build distribution packages for all platforms
- `npm run build:win` - Build Windows installer (NSIS)
- `npm run build:mac` - Build macOS DMG
- `npm run build:linux` - Build Linux AppImage and DEB packages

### Development Utilities
- `npm run clean` - Clean node_modules and package-lock.json, then reinstall
- `npm run pack` - Package without distribution (for testing)
- `npm run dist` - Alias for build command

### Testing Audio
- Use the "Audio Library" tab in the app to test individual audio files
- "Ring now" on a bell tests its whole audio sequence
- Audio files are stored in the `audio/` directory

## Application Architecture

### Main process (`src/main/`)
- `main.js` wires the modules together and owns the app lifecycle
- `shell.js` window, tray, menu, auto-start, quit
- `ipc.js` every channel the page may call (mirrored in `preload.js`)
- `scheduler.js` one-second clock check against the live schedule, 2 minute catch-up
- `bell-player.js` one bell at a time; `audio-window.js` + `src/audio-window/` play it
- `data-manager.js` JSON data, ids, backups, templates, reset; `importer.js`, `backups.js`
- `audio-library.js` sound folder; `data-dialogs.js` import/export; `updater.js`; `auth-manager.js`

### Interface (`src/renderer/`)
Plain ES modules, one per screen in `js/pages/`. Build elements with `h()` from `js/ui.js`;
never put names or file names into HTML strings. One stylesheet: `css/app.css`.

### Tests
`npm test` (no Electron needed)

### Dependencies
- **Electron 37.1.0** - Desktop application framework
- **bcryptjs** - Password hashing (production-safe alternative to bcrypt)
- **auto-launch** - System startup integration
- **electron-updater** - Auto-update functionality
- **node-machine-id** - Machine fingerprinting for security

### Development Notes
- Use development mode (`npm run dev`) for faster iteration with dev tools
- Audio files are managed in the `audio/` directory with metadata in JSON storage
- Authentication data is encrypted and machine-bound for security
- The application runs in system tray and supports background operation
- All IPC communication is handled through the main process with proper validation

### Security Considerations
- Authentication data uses AES-256-GCM encryption
- Machine binding prevents auth data transfer between computers
- Session management with automatic timeout
- Content Security Policy implemented for renderer process
- No plaintext password storage