# Contador de uso: La cuenta del calor

Worker de Cloudflare con un Durable Object que lleva la cuenta de aperturas de
la calculadora y, por categoría (ventiladores, aire, luces, otros), cuántas
veces se usó cada una. No guarda IP, cookies ni ningún dato personal: solo
números que suman +1.

Ya está desplegado en:

```
https://la-cuenta-del-calor-contador.nuevasnarrativas-ec.workers.dev
```

`ui/app.js` (constante `CONTADOR_URL`) ya apunta ahí, y `ORIGENES_PERMITIDOS`
en `src/index.ts` ya incluye `https://gisellvel.github.io`, que es donde vive
la calculadora. Si la embebes en ARC, hazlo con un `<iframe>` que apunte a esa
URL de GitHub Pages (pegar el HTML suelto en el módulo de ARC rompe las rutas
relativas a `ui/`, `src/` y `data/`).

La clave para `/stats` se generó al desplegar y no queda en este repo; si la
perdiste, rótala con el comando de más abajo.

## Si vuelves a tocar el código del Worker

Desde esta carpeta (`contador/`):

```
npm install
npx wrangler deploy
```

(El login y el secreto `CLAVE_STATS` ya quedaron configurados en esta cuenta de Cloudflare.)

Si cambia el dominio donde se publica la calculadora, edita `ORIGENES_PERMITIDOS`
en `src/index.ts` y vuelve a desplegar.

## Ver las cifras

```
https://la-cuenta-del-calor-contador.nuevasnarrativas-ec.workers.dev/stats?clave=LA_CLAVE
```

Muestra una tabla simple en el navegador. Añade `&formato=json` al final para obtener el JSON crudo.

## Reiniciar el contador (por ejemplo, al empezar otra temporada)

```
curl -X DELETE "https://la-cuenta-del-calor-contador.nuevasnarrativas-ec.workers.dev/stats?clave=LA_CLAVE"
```

Borra todos los conteos a cero. No se puede deshacer.

## Si quieres rotar la clave de /stats

```
npx wrangler secret put CLAVE_STATS
```

Pide una clave nueva y la reemplaza; no hace falta volver a desplegar.
