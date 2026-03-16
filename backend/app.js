const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(cors({
    origin: 'http://localhost',  // frontend served via nginx on port 80
    credentials: true             // allow cookies / sessions cross-origin
}));
app.use(session({
    secret: 'hackathon-forum-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false } // Use true if using https
}));

// Initialize DB
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        // Initialize tables
        db.serialize(() => {
            db.run(`
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            `);
            db.run(`
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    texto TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id)
                )
            `);
            console.log('Database tables verified/created.');
        });
    }
});

// Basic ping route to test server
app.get('/api/ping', (req, res) => {
    res.json({ message: 'pong' });
});

// ─── Auth Endpoints ──────────────────────────────────────────────────────────

const bcrypt = require('bcrypt');
const SALT_ROUNDS = 10;

// POST /api/register
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;

    // Backend validation
    if (!username || !password) {
        return res.status(400).json({ error: 'Se requiere nombre de usuario y contraseña.' });
    }
    if (username.length < 3 || username.length > 30) {
        return res.status(400).json({ error: 'El nombre de usuario debe tener entre 3 y 30 caracteres.' });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    try {
        // Hash the password before storing it
        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        // Parameterized query — safe from SQL Injection
        const query = `INSERT INTO users (username, password) VALUES (?, ?)`;
        db.run(query, [username, hashedPassword], function (err) {
            if (err) {
                // UNIQUE constraint on username
                if (err.message.includes('UNIQUE')) {
                    return res.status(409).json({ error: 'Nombre de usuario ya registrado.' });
                }
                return res.status(500).json({ error: 'El registro falló.' });
            }
            res.status(201).json({ message: 'Usuario registrado exitosamente.' });
        });
    } catch (err) {
        res.status(500).json({ error: 'Error del servidor.' });
    }
});

// POST /api/login
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Se requiere nombre de usuario y contraseña.' });
    }

    // Parameterized query — safe from SQL Injection
    const query = `SELECT * FROM users WHERE username = ?`;
    db.get(query, [username], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Error del servidor.' });

        // Do NOT reveal whether the user exists or the password is wrong — generic message
        if (!user) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }

        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }

        // Store user session (id and username only — never store the hash in session)
        req.session.user = { id: user.id, username: user.username };
        res.json({ message: 'Inicio de sesión exitoso.', user: { id: user.id, username: user.username } });
    });
});

// POST /api/logout
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ error: 'El cierre de sesión falló.' });
        res.json({ message: 'Sesión cerrada.' });
    });
});

// GET /api/me — check current session
app.get('/api/me', (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'No autenticado.' });
    }
    res.json({ user: req.session.user });
});

// ─── Middleware: require auth ─────────────────────────────────────────────────
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Debes iniciar sesión.' });
    }
    next();
}

// ─── Message Endpoints ────────────────────────────────────────────────────────

// GET /api/messages — list all messages, newest first
app.get('/api/messages', (req, res) => {
    const query = `
        SELECT messages.id, messages.texto, messages.created_at,
               users.username AS author
        FROM messages
        JOIN users ON messages.user_id = users.id
        ORDER BY messages.created_at DESC
    `;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'No se pudieron obtener los mensajes.' });
        res.json(rows);
    });
});

// POST /api/messages — post a new message (must be logged in)
app.post('/api/messages', requireAuth, (req, res) => {
    const { texto } = req.body;
    const userId = req.session.user.id;

    if (!texto || texto.trim().length === 0) {
        return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
    }
    if (texto.length > 500) {
        return res.status(400).json({ error: 'El mensaje es demasiado largo (máximo 500 caracteres).' });
    }

    const query = `INSERT INTO messages (user_id, texto) VALUES (?, ?)`;
    db.run(query, [userId, texto.trim()], function (err) {
        if (err) return res.status(500).json({ error: 'No se pudo publicar el mensaje.' });
        res.status(201).json({ id: this.lastID, message: 'Mensaje publicado.' });
    });
});

// DELETE /api/messages/:id — delete own message (must be logged in and owner)
app.delete('/api/messages/:id', requireAuth, (req, res) => {
    const messageId = req.params.id;
    const userId = req.session.user.id;

    // First, check if the message belongs to the requesting user
    db.get(`SELECT * FROM messages WHERE id = ?`, [messageId], (err, row) => {
        if (err) return res.status(500).json({ error: 'Error del servidor.' });
        if (!row) return res.status(404).json({ error: 'Mensaje no encontrado.' });
        if (row.user_id !== userId) {
            return res.status(403).json({ error: 'Solo puedes eliminar tus propios mensajes.' });
        }

        db.run(`DELETE FROM messages WHERE id = ?`, [messageId], (err) => {
            if (err) return res.status(500).json({ error: 'No se pudo eliminar el mensaje.' });
            res.json({ message: 'Mensaje eliminado.' });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
});
