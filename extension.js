const vscode = require('vscode');
const path = require('path');
const player = require('play-sound')();
const fs = require('fs');

let lastPlayed = 0;
let settings = {
    enableBuildErrorSound: true,
    enableLineErrorSound: true,
    enableDjangoSound: true,
    buildErrorSoundPath: '',
    lineErrorSoundPath: '',
    djangoSoundPath: '',
    reactSoundPath: ''
};
const lastErrorCounts = new Map();

function loadSettings() {
    const config = vscode.workspace.getConfiguration('error-sound-extension');
    settings.enableBuildErrorSound = config.get('enableBuildErrorSound', true);
    settings.enableLineErrorSound = config.get('enableLineErrorSound', true);
    settings.enableDjangoSound = config.get('enableDjangoSound', true);
    settings.buildErrorSoundPath = (config.get('buildErrorSoundPath', '') || '').trim();
    settings.lineErrorSoundPath = (config.get('lineErrorSoundPath', '') || '').trim();
    settings.djangoSoundPath = (config.get('djangoSoundPath', '') || '').trim();
    settings.reactSoundPath = (config.get('reactSoundPath', '') || '').trim();
}

function getWorkspaceRoot() {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
        const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
        if (folder) return folder.uri.fsPath;
    }
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0) {
        return folders[0].uri.fsPath;
    }
    return null;
}

function resolveSoundPath(configPath, defaultPath) {
    if (!configPath) return defaultPath;
    if (path.isAbsolute(configPath)) return configPath;
    const root = getWorkspaceRoot();
    if (!root) return configPath;
    return path.join(root, configPath);
}

function playSound(file) {
    // Check if file exists first
    if (!fs.existsSync(file)) {
        vscode.window.showErrorMessage(`Sound file not found: ${file}`);
        return;
    }

    const now = Date.now();
    if (now - lastPlayed < 3000) return;
    lastPlayed = now;

    player.play(file, function(err) {
        if (err) {
            console.error('Sound playback error:', err);
            vscode.window.showErrorMessage(`Failed to play sound: ${err.message}`);
        }
    });
}

function activate(context) {
    console.log('Error Sound Extension is now active!');

    loadSettings();

    const defaultDjangoSound = path.join(context.extensionPath, 'fahhhhh.wav');
    const defaultReactSound = path.join(context.extensionPath, 'fahhhhh.wav');
    const defaultErrorSound = path.join(context.extensionPath, 'fahhhhh.wav');
    
    // Log sound paths for debugging
    console.log('Sound paths:', {
        django: defaultDjangoSound,
        react: defaultReactSound,
        error: defaultErrorSound
    });

    // Check if sound files exist
    [defaultDjangoSound, defaultReactSound, defaultErrorSound].forEach(soundPath => {
        if (!fs.existsSync(soundPath)) {
            vscode.window.showWarningMessage(`Sound file missing: ${path.basename(soundPath)}`);
        }
    });

    const configListener = vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration('error-sound-extension')) {
            loadSettings();
        }
    });
    context.subscriptions.push(configListener);

    const activeEditor = vscode.window.activeTextEditor;
    if (activeEditor) {
        const uri = activeEditor.document.uri;
        const diagnostics = vscode.languages.getDiagnostics(uri);
        const initialErrorCount = diagnostics.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
        lastErrorCounts.set(uri.toString(), initialErrorCount);
    }

    const diagnosticsListener = vscode.languages.onDidChangeDiagnostics(() => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            return;
        }

        const uri = editor.document.uri;
        const diagnostics = vscode.languages.getDiagnostics(uri);
        const errorCount = diagnostics.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
        const key = uri.toString();
        const previousCount = lastErrorCounts.get(key) || 0;

        // When errors appear (and sound is enabled), play the error sound + popup
        if (settings.enableLineErrorSound && errorCount > previousCount && errorCount > 0) {
            const soundPath = resolveSoundPath(settings.lineErrorSoundPath, defaultErrorSound);
            playSound(soundPath);
            vscode.window.showWarningMessage('New errors detected in this file.');
        }

        // When all errors are cleared after there were some, show a popup
        if (previousCount > 0 && errorCount === 0) {
            vscode.window.showInformationMessage('Everything looks fine now. No more errors in this file.');
        }

        lastErrorCounts.set(key, errorCount);
    });
    context.subscriptions.push(diagnosticsListener);

    // Create terminal listener (uses proposed API: terminalDataWriteEvent)
try {
    if (vscode.window.onDidWriteTerminalData) {
        const terminalDataListener = vscode.window.onDidWriteTerminalData((e) => {
            const text = e.data.toLowerCase();

            // Log terminal output for debugging (optional, remove in production)
            console.log('Terminal output:', text.substring(0, 100) + '...');

            // ONLY PLAY FOR ACTUAL ERRORS - remove Django/React startup sounds
            
            // Terminal error/build patterns - make these more specific
            if (settings.enableBuildErrorSound) {
                // More specific error patterns that indicate actual failures
                const errorPatterns = [
                    // Python/Django specific errors
                    "traceback (most recent call last)",
                    "django.core.exceptions",
                    "importerror:",
                    "modulenotfounderror:",
                    "syntaxerror:",
                    "indentationerror:",
                    "nameerror:",
                    "typeerror:",
                    "valueerror:",
                    "keyerror:",
                    "attributeerror:",
                    "operationalerror:",
                    "integrityerror:",
                    "django.db.utils",
                    
                    // Build failures
                    "build failed",
                    "compilation failed",
                    "failed to compile",
                    "build error",
                    "compilation error",
                    
                    // General errors (with colons to avoid matching normal text)
                    "error:",
                    "error occurred",
                    "error while",
                    "failed:",
                    "failure:",
                    "exception:",
                    
                    // Module not found
                    "cannot find module",
                    "module not found",
                    "package not found",
                    
                    // Syntax/Reference errors in JS/TS
                    "unexpected token",
                    "is not defined",
                    "cannot read property",
                    "cannot read properties",
                    
                    // Port already in use (common error)
                    "address already in use",
                    "port is already in use",
                    "error: listen eaddrinuse",
                    
                    // Permission errors
                    "permission denied",
                    "eacces: permission denied",
                    
                    // Django specific
                    "you have 18 unapplied migration(s)",
                    "django.db.migrations.exceptions",
                    
                    // Webpack/Vite errors
                    "failed to load",
                    "error in",
                    "module build failed",
                    "chunk failed",
                    "assets failed",
                    
                    // Connection/Network errors
                    "connection refused",
                    "connect econnrefused",
                    "socket hang up",
                    "network error",
                    
                    // Timeout errors
                    "timeout",
                    "timed out",
                    
                    // File system errors
                    "enoent:",
                    "eisdir:",
                    "eexist:",
                    
                    // Memory/Heap errors
                    "javascript heap out of memory",
                    "allocation failed",
                    
                    // Generic error indicators
                    "exited with code 1",
                    "exit code 1",
                    "terminated with error",
                    "fatal:",
                    "uncaught exception",
                    "unhandled rejection"
                ];

                // Check if text contains any error pattern
                const hasError = errorPatterns.some(pattern => text.includes(pattern));
                
                if (hasError) {
                    console.log('Error pattern matched!', text);
                    const soundPath = resolveSoundPath(settings.buildErrorSoundPath, defaultErrorSound);
                    playSound(soundPath);
                    vscode.window.showWarningMessage('Build/terminal error detected. Check the terminal output.');
                }
            }
        });

        // Add listener to subscriptions
        context.subscriptions.push(terminalDataListener);
    }
} catch (err) {
    console.error('Terminal data events are not available (proposed API not enabled). Terminal-based sounds are disabled.', err);
    vscode.window.showWarningMessage('Error Sound Extension: terminal-based sounds are disabled because the terminalDataWriteEvent proposed API is not enabled.');
}
}

function deactivate() {}

module.exports = {
    activate,
    deactivate
};