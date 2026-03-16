# 💬 CodeForum

**CodeForum** es un foro de mensajes sencillo, seguro y moderno, desarrollado como parte de un Hackathon de 12 horas.

## 🚀 Tecnologías

- **Backend**: Node.js + Express.js
- **Base de Datos**: SQLite (almacenada localmente en `/backend/database.sqlite`)
- **Frontend**: HTML5, CSS3 (Modern Dark Theme), Bootstrap 5 y jQuery.
- **Contenerización**: Docker + Docker Compose.

## 🛠️ Cómo arrancar el proyecto

Asegúrate de tener Docker instalado y ejecuta:

```bash
docker-compose up --build
```

- La aplicación estará disponible en: **http://localhost**
- La API estará escuchando en: **http://localhost:3000**

## ✨ Características

- **Autenticación Segura**: Registro e inicio de sesión con hashing de contraseñas mediante `bcrypt`.
- **Muro de Mensajes**: Publicación de mensajes en tiempo real (vía AJAX).
- **Protección de Recursos**: Un usuario solo puede eliminar sus propios mensajes.
- **Diseño Moderno**: Interfaz oscura con efectos de cristal (glassmorphism), gradientes y animaciones.

## 🔒 Auditoría de Seguridad

Este proyecto ha sido diseñado para un ejercicio de auditoría. Se han mitigado riesgos críticos pero se han dejado vulnerabilidades intencionadas para su descubrimiento:

### Mitigado ✅
- Inyección SQL (Consultas parametrizadas).
- XSS (Escapado de texto en el frontend).
- Almacenamiento seguro de contraseñas.
- Control de acceso (IDOR) en borrado de mensajes.

### Pendiente (Para la fase de auditoría) 🚩
- El secreto de sesión está 'hardcodeado' en el código.
- Falta protección CSRF.
- Faltan cabeceras de seguridad (Helmet).
- Uso de `MemoryStore` para sesiones.

---
*Desarrollado durante el Hackathon DAM/DAW.*
