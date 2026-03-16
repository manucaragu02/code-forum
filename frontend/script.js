const API = 'http://localhost:3000/api';
let currentUser = null;

// ─── UI helpers ──────────────────────────────────────────────────────────────

function showLoggedIn(user) {
    currentUser = user;
    $('#nav-loggedout').addClass('d-none');
    $('#nav-loggedin').removeClass('d-none');
    $('#nav-username').text('👤 ' + user.username);
    $('#post-box').removeClass('d-none');
}

function showLoggedOut() {
    currentUser = null;
    $('#nav-loggedout').removeClass('d-none');
    $('#nav-loggedin').addClass('d-none');
    $('#post-box').addClass('d-none');
}

function formatDate(dateStr) {
    return new Date(dateStr).toLocaleString();
}

// ─── Message Wall ─────────────────────────────────────────────────────────────

function loadMessages() {
    $.ajax({
        url: API + '/messages',
        method: 'GET',
        success(messages) {
            const $wall = $('#message-wall');
            if (messages.length === 0) {
                $wall.html('<p class="text-muted">No hay mensajes todavía. ¡Sé el primero en publicar!</p>');
                return;
            }
            let html = '';
            messages.forEach(msg => {
                const isOwn = currentUser && msg.author === currentUser.username;
                const deleteBtn = isOwn
                    ? `<button class="btn btn-outline-danger btn-sm btn-delete ms-2" data-id="${msg.id}">🗑 Eliminar</button>`
                    : '';
                html += `
                <div class="card message-card" id="msg-${msg.id}">
                    <div class="card-body">
                        <p class="card-text mb-1">${escapeHtml(msg.texto)}</p>
                        <div class="message-meta d-flex justify-content-between align-items-center">
                            <span>— <strong>${escapeHtml(msg.author)}</strong> · ${formatDate(msg.created_at)}</span>
                            ${deleteBtn}
                        </div>
                    </div>
                </div>`;
            });
            $wall.html(html);
        },
        error() {
            $('#message-wall').html('<p class="text-danger">No se pudieron cargar los mensajes.</p>');
        }
    });
}

// Prevent XSS by escaping HTML before rendering user content
function escapeHtml(text) {
    return $('<div>').text(text).html();
}

// ─── Register ────────────────────────────────────────────────────────────────

$('#btn-register').on('click', function () {
    const username = $('#reg-username').val().trim();
    const password = $('#reg-password').val();
    const confirm = $('#reg-confirm').val();
    const $err = $('#register-error');
    const $ok = $('#register-success');

    $err.addClass('d-none');
    $ok.addClass('d-none');

    if (password !== confirm) {
        $err.text('Las contraseñas no coinciden.').removeClass('d-none');
        return;
    }

    $.ajax({
        url: API + '/register',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ username, password }),
        success() {
            $ok.text('¡Registrado! Ya puedes iniciar sesión.').removeClass('d-none');
            $('#reg-username, #reg-password, #reg-confirm').val('');
        },
        error(xhr) {
            $err.text(xhr.responseJSON?.error || 'El registro falló.').removeClass('d-none');
        }
    });
});

// ─── Login ───────────────────────────────────────────────────────────────────

$('#btn-login').on('click', function () {
    const username = $('#login-username').val().trim();
    const password = $('#login-password').val();
    const $err = $('#login-error');

    $err.addClass('d-none');

    $.ajax({
        url: API + '/login',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ username, password }),
        xhrFields: { withCredentials: true },
        success(data) {
            showLoggedIn(data.user);
            $('#loginModal').modal('hide');
            $('#login-username, #login-password').val('');
            loadMessages();
        },
        error(xhr) {
            $err.text(xhr.responseJSON?.error || 'El inicio de sesión falló.').removeClass('d-none');
        }
    });
});

// ─── Logout ──────────────────────────────────────────────────────────────────

$('#btn-logout').on('click', function () {
    $.ajax({
        url: API + '/logout',
        method: 'POST',
        xhrFields: { withCredentials: true },
        complete() {
            showLoggedOut();
            loadMessages();
        }
    });
});

// ─── Post a message ───────────────────────────────────────────────────────────

$('#message-input').on('input', function () {
    $('#char-count').text($(this).val().length);
});

$('#btn-post').on('click', function () {
    const texto = $('#message-input').val().trim();
    const $err = $('#post-error');
    $err.addClass('d-none');

    if (!texto) {
        $err.text('El mensaje no puede estar vacío.').removeClass('d-none');
        return;
    }

    $.ajax({
        url: API + '/messages',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ texto }),
        xhrFields: { withCredentials: true },
        success() {
            $('#message-input').val('');
            $('#char-count').text('0');
            loadMessages();
        },
        error(xhr) {
            $err.text(xhr.responseJSON?.error || 'No se pudo publicar el mensaje.').removeClass('d-none');
        }
    });
});

// ─── Delete a message (delegated event) ──────────────────────────────────────

$('#message-wall').on('click', '.btn-delete', function () {
    const id = $(this).data('id');
    if (!confirm('¿Eliminar este mensaje?')) return;

    $.ajax({
        url: API + '/messages/' + id,
        method: 'DELETE',
        xhrFields: { withCredentials: true },
        success() {
            $('#msg-' + id).fadeOut(300, function () { $(this).remove(); });
        },
        error(xhr) {
            alert(xhr.responseJSON?.error || 'No se pudo eliminar el mensaje.');
        }
    });
});

// ─── Init ─────────────────────────────────────────────────────────────────────

$(function () {
    // Check if user already has a valid session (e.g., page refresh)
    $.ajax({
        url: API + '/me',
        method: 'GET',
        xhrFields: { withCredentials: true },
        success(data) {
            showLoggedIn(data.user);
        },
        complete() {
            loadMessages();
        }
    });
});
