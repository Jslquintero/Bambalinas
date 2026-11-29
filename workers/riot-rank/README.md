# Rango de Riot en Stream Buddy

Para probar LoL o TFT en PowerShell, establece `$env:RIOT_API_KEY` con tu clave de desarrollo antes de ejecutar `npm start`. En Rango de Riot, guarda tu cuenta, región y cola. Copia la salida a OBS o TikTok LIVE Studio. El panel consulta al guardar y la salida abierta actualiza el rango cada cinco minutos. La última lectura se guarda en cada perfil.

## Publicación con Workers Free

Registra el producto y solicita la clave de producción en el [portal de Riot](https://developer.riotgames.com/). Desde esta carpeta y con una cuenta de Cloudflare en Workers Free:

```powershell
npx wrangler login
npx wrangler deploy
npx wrangler secret put RIOT_API_KEY
```

Introduce la clave cuando Wrangler la solicite. Por defecto, Stream Buddy consulta `https://stream-buddy-rank.streambuddy.workers.dev/rank`. El instalador incluye la URL y la clave del servicio permanece en Cloudflare. Para usar otro Worker, configura `RIOT_RANK_WORKER_URL` con su origen HTTPS y reinicia Stream Buddy. El Worker guarda cada respuesta válida en caché durante cinco minutos.
