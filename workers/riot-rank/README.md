# Rango de Riot en Stream Buddy

Para probar LoL o TFT en PowerShell, establece `$env:RIOT_API_KEY` con tu clave de desarrollo antes de ejecutar `npm start`. En Rango de Riot, guarda tu cuenta, región y cola. Copia la salida a OBS o TikTok LIVE Studio. El panel consulta al guardar y la salida abierta actualiza el rango cada cinco minutos. La última lectura se guarda en cada perfil.

## Publicación con Workers Free

Registra el producto y solicita la clave de producción en el [portal de Riot](https://developer.riotgames.com/). Desde esta carpeta y con una cuenta de Cloudflare en Workers Free:

```powershell
npx wrangler login
npx wrangler deploy
npx wrangler secret put RIOT_API_KEY
```

Introduce la clave cuando Wrangler la solicite. Configura `RIOT_RANK_WORKER_URL` con el origen HTTPS workers.dev que imprima el despliegue y reinicia Stream Buddy. Para distribuir el instalador con el servicio ya configurado, define ese origen como valor predeterminado en modules/riot/index.js antes de compilar. La clave permanece en Cloudflare. El Worker sirve GET /rank y guarda cada respuesta válida en caché durante cinco minutos.
