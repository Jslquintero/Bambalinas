"""Optional TikTok connector. stdout is a JSON-lines protocol, never a shell command."""
import asyncio
import json
import sys
import logging
import os
from pathlib import Path
from datetime import datetime

LOG = Path(os.environ['STUDIO_BRIDGE_LOG']) if 'STUDIO_BRIDGE_LOG' in os.environ else Path(__file__).resolve().parent / 'runtime' / 'bridge-events.jsonl'


def emit(kind, **data):
    record = dict(kind=kind, **data)
    print(json.dumps(record, ensure_ascii=True), flush=True)
    if kind not in ('comment', 'like'):
        try:
            LOG.parent.mkdir(exist_ok=True)
            if LOG.exists() and LOG.stat().st_size > 100_000:
                LOG.write_text('', encoding='utf-8')
            with LOG.open('a', encoding='utf-8') as output:
                output.write(json.dumps(dict(time=datetime.now().isoformat(), **record), ensure_ascii=True) + '\n')
        except OSError:
            pass


async def run_session(client, timeout=45):
    # start() returns a running Task; keep the event loop alive until it finishes.
    task = await asyncio.wait_for(client.start(), timeout=timeout)
    await task


def comment_data(event):
    user = getattr(event, 'user', None)
    display = None
    if user is not None:
        display = (getattr(user, 'unique_id', None) or getattr(user, 'display_id', None)
                   or getattr(user, 'id', None) or getattr(user, 'nickname', None))
    text = getattr(event, 'content', None) or getattr(event, 'comment', None)
    if not isinstance(text, str):
        # Algunos mensajes del anfitrion llegan como texto enriquecido.
        text = getattr(text, 'default_pattern', None) or getattr(text, 'text', None)
    if not isinstance(text, str) or not text.strip():
        raise ValueError('TikTok envio un comentario sin texto legible.')
    return dict(userId=identity(user), user=str(display or 'usuario'), text=text,
                uniqueId=normalize_unique_id(getattr(user, 'unique_id', None)), avatar=avatar_url(user))


def normalize_unique_id(value):
    if not isinstance(value, str):
        return ''
    return value.strip().lstrip('@').lower()[:64]


def room_owner(client, event):
    unique = normalize_unique_id(getattr(event, 'unique_id', None))
    numeric = ''
    try:
        info = getattr(client, 'room_info', None) or {}
    except Exception:
        info = {}
    if isinstance(info, dict):
        # TikTokLive expone la sala cargada; la forma cambia entre versiones.
        for candidate in (info.get('owner'), (info.get('data') or {}).get('owner')):
            if not isinstance(candidate, dict):
                continue
            unique = unique or normalize_unique_id(candidate.get('uniqueId'))
            numeric = str(candidate.get('idStr') or candidate.get('id_str') or candidate.get('id') or '').strip()
            if unique:
                break
    return unique, numeric[:32]


def avatar_url(user):
    for field in ('avatar_thumb', 'avatar_medium', 'avatar_large'):
        image = getattr(user, field, None)
        for url in getattr(image, 'url_list', None) or []:
            if isinstance(url, str) and url.startswith(('https://', 'http://')):
                return url
    return ''


def identity(user):
    if user is None:
        return ''
    for field in ('id', 'unique_id', 'display_id', 'nickname'):
        value = getattr(user, field, None)
        if value is not None and str(value).strip():
            return str(value).strip()[:128]
    return ''


def alert_candidates(event):
    candidates = [getattr(event, 'user', None)]
    # Barrage-based SuperFan events carry the viewer in a formatted text piece.
    for content in (getattr(event, 'content', None), getattr(event, 'common_barrage_content', None)):
        for piece in getattr(content, 'pieces', None) or []:
            candidates.append(getattr(getattr(piece, 'user_value', None), 'user', None))
    return candidates


def alert_user(event):
    for user in alert_candidates(event):
        value = (getattr(user, 'nickname', None) or getattr(user, 'unique_id', None)
                 or getattr(user, 'display_id', None) or getattr(user, 'id', None))
        if value:
            return str(value)[:80]
    return 'usuario'


def alert_identity(event):
    for user in alert_candidates(event):
        value = identity(user)
        if value:
            return value
    return ''


def alert_data(event):
    return dict(userId=alert_identity(event), user=alert_user(event), avatar=avatar_url(getattr(event, 'user', None)))


class BridgeLogHandler(logging.Handler):
    def emit(self, record):
        if record.levelno >= logging.WARNING:
            emit('diagnostic', text='Aviso del conector: ' + record.getMessage()[:700])


def explain_error(exc):
    name = type(exc).__name__
    if isinstance(exc, TimeoutError):
        return 'TikTok no completo la conexion en 45 segundos. Intenta de nuevo y revisa si el LIVE abre en el navegador.'
    if name == 'UserOfflineError':
        return 'TikTok no detecta un LIVE activo para ese usuario. Comprueba el @ y que el directo sea publico.'
    if name == 'UserNotFoundError':
        return 'TikTok no reconoce esa cuenta como emisor de LIVE. Comprueba el @ y que la cuenta pueda emitir directos.'
    if name in ('ConnectError', 'ProxyError', 'ConnectTimeout'):
        return 'No se pudo alcanzar TikTok o el servicio de conexion. Revisa la red, VPN o proxy.'
    if 'RateLimit' in name:
        return 'El servicio de firma limito los intentos. Espera antes de volver a conectar.'
    if 'Sign' in name or 'Premium' in name:
        return 'Fallo el servicio externo de firma de TikTok. Revisa el detalle tecnico en Actividad.'
    if 'Restricted' in name:
        return 'El LIVE tiene una restriccion que impide el acceso del conector.'
    return 'No se pudo conectar al LIVE. Revisa el detalle tecnico en Actividad.'


async def main():
    try:
        from TikTokLive import TikTokLiveClient
        from TikTokLive.events import CommentEvent, ConnectEvent, DisconnectEvent, WebsocketResponseEvent, FollowEvent, GiftEvent, ShareEvent, LikeEvent
        if sys.argv[1:] == ['--self-test']:
            from TikTokLive.events import SuperFanEvent, JoinEvent, SubNotifyEvent, EnvelopeEvent
            TikTokLiveClient(unique_id='streambuddy')
            return
        client = TikTokLiveClient(unique_id=sys.argv[1])
        client.logger.addHandler(BridgeLogHandler())
        stats = dict(events=0, comments=0, connected=False)
        loop = asyncio.get_running_loop()
        loop.set_exception_handler(lambda _loop, context: emit(
            'diagnostic', text='Error procesando eventos del chat: ' +
            str(context.get('exception') or context.get('message'))[:700]))

        @client.on(ConnectEvent)
        async def connected(event):
            stats['connected'] = True
            owner, owner_id = room_owner(client, event)
            emit('status', text=f'Conectado al directo @{event.unique_id} (sala {event.room_id})',
                 owner=owner, ownerId=owner_id, room=str(getattr(event, 'room_id', '') or ''))

        @client.on(DisconnectEvent)
        async def disconnected(event):
            stats['connected'] = False
            emit('status', text='Desconectado del directo')

        @client.on(WebsocketResponseEvent)
        def traffic(event):
            stats['events'] += 1

        @client.on(CommentEvent)
        async def comment(event):
            try:
                data = comment_data(event)
                stats['comments'] += 1
                emit('comment', **data)
            except Exception as exc:
                emit('diagnostic', text=f'No se pudo leer un comentario: {type(exc).__name__}: {exc}')

        try:
            from TikTokLive.events import SuperFanEvent
        except ImportError:
            emit('diagnostic', text='Actualiza el conector desde Preparar para recibir alertas Super Fan (TikTokLive 6.6.6 o superior).')
        else:
            @client.on(SuperFanEvent)
            async def superfan(event):
                emit('superfan', **alert_data(event))

        try:
            from TikTokLive.events import JoinEvent, SubNotifyEvent, EnvelopeEvent
        except ImportError:
            emit('diagnostic', text='Actualiza el conector desde Preparar para recibir entradas, suscripciones y cofres.')
        else:
            @client.on(JoinEvent)
            async def joined(event):
                if getattr(event, 'user', None) is None:
                    return
                action = getattr(event, 'action', 0)
                if getattr(action, 'value', action) == 3:
                    return
                emit('join', **alert_data(event))

            @client.on(SubNotifyEvent)
            async def subscribed(event):
                if getattr(event, 'user', None) is None:
                    return
                status = str(getattr(event, 'subscribing_status', '') or '').lower()
                if 'unsub' in status:
                    return
                emit('sub', **alert_data(event), subKind='subscribe')

            @client.on(EnvelopeEvent)
            async def chest(event):
                info = getattr(event, 'envelope_info', None) or getattr(event, 'envelope', None)
                if info is None:
                    return
                user_id = str(getattr(info, 'send_user_id', '') or '')
                user_name = str(getattr(info, 'send_user_name', '') or user_id or 'usuario')
                if not user_id and user_name == 'usuario':
                    return
                image = getattr(info, 'send_user_avatar', None)
                avatar = next((url for url in (getattr(image, 'url_list', None) or [])
                               if isinstance(url, str) and url.startswith(('https://', 'http://'))), '')
                diamonds = getattr(info, 'diamond_count', 0)
                try:
                    diamonds = max(0, int(diamonds or 0))
                except (TypeError, ValueError):
                    diamonds = 0
                emit('chest', userId=user_id, user=user_name[:80], avatar=avatar, coins=diamonds)

        @client.on(FollowEvent)
        async def followed(event):
            emit('follow', **alert_data(event))

        @client.on(ShareEvent)
        async def shared(event):
            emit('share', **alert_data(event))

        @client.on(LikeEvent)
        async def liked(event):
            user = getattr(event, 'user', None)
            user_id = identity(user)
            count = getattr(event, 'count', 0)
            if user_id and isinstance(count, int) and count > 0:
                message_id = getattr(getattr(event, 'common', None), 'msg_id', None)
                emit('like', userId=user_id, user=alert_user(event), count=count, avatar=avatar_url(user),
                     messageId=str(message_id) if message_id else '')

        @client.on(GiftEvent)
        async def gifted(event):
            if getattr(event, 'streaking', False):
                return
            user = getattr(event, 'user', None)
            user_id = identity(user)
            gift = getattr(event, 'gift', None)
            count = max(1, int(getattr(event, 'repeat_count', 1) or 1))
            diamonds = max(0, int(getattr(gift, 'diamond_count', 0) or 0)) * count
            emit('gift', userId=user_id, user=alert_user(event),
                 avatar=avatar_url(user), gift=str(getattr(gift, 'name', None) or 'Regalo')[:80],
                 count=count, diamonds=diamonds)

        async def monitor():
            while True:
                await asyncio.sleep(15)
                if stats['connected']:
                    emit('metrics', text=f"Eventos recibidos: {stats['events']} | Comentarios recibidos: {stats['comments']}",
                         events=stats['events'], comments=stats['comments'])

        emit('status', text='Conectando a TikTok...')
        monitor_task = asyncio.create_task(monitor())
        try:
            await run_session(client)
        finally:
            monitor_task.cancel()
        emit('status', text='La conexion al LIVE ha terminado. Puedes volver a conectar.')
    except Exception as exc:
        emit('error', text=explain_error(exc), detail=f'{type(exc).__name__}: {exc}')
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
