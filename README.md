# Portal de aplicaciones Below Trade

Página estática con todos los enlaces (apps) que usan coordinadores y gerentes.

## Agregar o cambiar una app
Entra al panel de administración (https://links-apps-admin.onrender.com) con tu usuario y contraseña,
edita la lista y pulsa Guardar. El panel guarda `links.json` en este repositorio y Render vuelve a publicar
el portal solo (~1 minuto). También puedes editar `links.json` directo en GitHub.

```json
{ "name": "Nombre de la app", "url": "https://...", "categoria": "Comercial", "descripcion": "Opcional" }
```

Solo se aceptan enlaces que empiecen con `https://`.

## Despliegue
Render Static Site: sin comando de build, carpeta de publicación `.` (ver `render.yaml`).

## Panel de administración (`admin/`)
Servicio web Node en Render (sin dependencias). Variables de entorno:

| Variable | Qué es |
|---|---|
| `ADMIN_USER` | Usuario administrador |
| `ADMIN_PASSWORD` | Contraseña del administrador (la defines tú en Render) |
| `GITHUB_TOKEN` | Token fine-grained de GitHub con permiso *Contents: Read and write* solo sobre `Links_apps` |
| `GITHUB_REPO` | `gilbertoagustoruiz-rgb/Links_apps` |
| `PORTAL_URL` | URL pública del portal |

Para cambiar la contraseña, edita `ADMIN_PASSWORD` en Render; las sesiones abiertas se cierran solas.
