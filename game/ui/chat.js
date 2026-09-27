function getPlayerName() {
    const keys = [
        'projectMinecraft.playerUsername',
        'project-minecraft-player-username',
        'minecraft.playerUsername',
        'playerUsername'
    ];

    for (const key of keys) {
        const value = localStorage.getItem(key)?.trim();
        if (value) return value.slice(0, 24);
    }

    return 'Player';
}

function isEditableTarget(target) {
    return Boolean(
        target &&
        (
            target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable
        )
    );
}

export function setupGameChat({
    renderer,
    onSubmit = null
} = {}) {
    const root = document.createElement('div');
    root.id = 'pm-game-chat-ui';
    root.innerHTML = `
        <div class="pm-chat" id="pm-game-chat">
            <div class="pm-chat-log" id="pm-game-chat-log"></div>
            <form class="pm-chat-form" id="pm-game-chat-form">
                <span>&gt;</span>
                <input id="pm-game-chat-input" maxlength="256" autocomplete="off" spellcheck="false" aria-label="Chat e comandos">
            </form>
        </div>
    `;
    document.body.appendChild(root);

    const chat = root.querySelector('#pm-game-chat');
    const chatLog = root.querySelector('#pm-game-chat-log');
    const chatForm = root.querySelector('#pm-game-chat-form');
    const chatInput = root.querySelector('#pm-game-chat-input');

    let submitHandler =
        typeof onSubmit === 'function'
            ? onSubmit
            : null;

    function clear() {
        chatLog.replaceChildren();
        chat.classList.remove('has-message');
        clearTimeout(chat._fadeTimer);
    }

    function addLine(text, kind = 'chat') {
        const line = document.createElement('div');
        line.className = `pm-chat-line ${kind}`;
        line.textContent = String(text ?? '');
        chatLog.appendChild(line);

        while (chatLog.children.length > 80) {
            chatLog.firstElementChild?.remove();
        }

        chatLog.scrollTop = chatLog.scrollHeight;
        chat.classList.add('has-message');
        clearTimeout(chat._fadeTimer);
        chat._fadeTimer = setTimeout(() => {
            if (!document.body.classList.contains('game-chat-open')) {
                chat.classList.remove('has-message');
            }
        }, 7000);
    }

    function open(initialValue = '') {
        if (
            document.body.classList.contains('pause-open') ||
            document.body.classList.contains('inventory-open')
        ) {
            return false;
        }

        document.body.classList.add('game-chat-open');
        chat.classList.add('open', 'has-message');
        chatInput.value = String(initialValue || '');

        window.dispatchEvent(
            new CustomEvent('project-minecraft-input-reset')
        );

        document.exitPointerLock?.();

        requestAnimationFrame(() => {
            chatInput.focus();
            const end = chatInput.value.length;
            chatInput.setSelectionRange(end, end);
        });

        return true;
    }

    function close({ restorePointer = true } = {}) {
        if (!document.body.classList.contains('game-chat-open')) {
            return;
        }

        document.body.classList.remove('game-chat-open');
        chat.classList.remove('open');
        chatInput.blur();

        window.dispatchEvent(
            new CustomEvent('project-minecraft-input-reset')
        );

        if (
            restorePointer &&
            !document.body.classList.contains('pause-open') &&
            !document.body.classList.contains('inventory-open') &&
            renderer?.domElement &&
            document.pointerLockElement !== renderer.domElement
        ) {
            try {
                renderer.domElement.requestPointerLock?.();
            }
            catch {}
        }
    }

    function submit(text) {
        const value = String(text || '').trim();
        if (!value) return true;

        if (submitHandler) {
            return submitHandler(value) !== false;
        }

        addLine(`<${getPlayerName()}> ${value}`, 'chat');
        return true;
    }

    chatForm.addEventListener('submit', event => {
        event.preventDefault();

        const accepted = submit(chatInput.value);
        if (!accepted) {
            chatInput.focus();
            return;
        }

        chatInput.value = '';
        close({ restorePointer: true });
    });

    function onKeyDown(event) {
        const openNow =
            document.body.classList.contains('game-chat-open');

        if (openNow) {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                close({ restorePointer: true });
            }
            return;
        }

        if (
            isEditableTarget(event.target) ||
            document.body.classList.contains('pause-open') ||
            document.body.classList.contains('inventory-open')
        ) {
            return;
        }

        if (event.key === '/' && !event.repeat) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open('/');
            return;
        }

        if (
            !event.repeat &&
            (
                event.key === 'Enter' ||
                event.key === 't' ||
                event.key === 'T'
            )
        ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open('');
        }
    }

    window.addEventListener('keydown', onKeyDown, true);

    return {
        addLine,
        clear,
        open,
        close,
        submit,
        isOpen: () => document.body.classList.contains('game-chat-open'),
        setSubmitHandler(handler) {
            submitHandler =
                typeof handler === 'function'
                    ? handler
                    : null;
        },
        dispose() {
            window.removeEventListener('keydown', onKeyDown, true);
            close({ restorePointer: false });
            clearTimeout(chat._fadeTimer);
            root.remove();
        }
    };
}
