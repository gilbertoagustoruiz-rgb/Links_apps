# Portal de aplicaciones Below Trade

Página estática con todos los enlaces (apps) que usan coordinadores y gerentes.

## Agregar o cambiar una app
Edita `links.json` (desde GitHub mismo) y guarda el commit. Render vuelve a publicar solo.

```json
{ "name": "Nombre de la app", "url": "https://...", "categoria": "Comercial", "descripcion": "Opcional" }
```

Solo se aceptan enlaces que empiecen con `https://`.

## Despliegue
Render Static Site: sin comando de build, carpeta de publicación `.` (ver `render.yaml`).
