"""Puente a la luz: la app (abierta desde este computador) manda las tramas y este programa las pasa
al dongle RY-AI2 por Bluetooth. Sirve cuando el navegador no logra verlo. Necesita `bleak`."""
import asyncio
import threading
import time

try:
    from bleak import BleakClient, BleakScanner
except ImportError:
    BleakClient = None

WRITE = "0000ae03-0000-1000-8000-00805f9b34fb"
HANDSHAKE = bytes([0xBB, 0x99, 0x77, 0x01, 0x77, 0x99, 0x00, 0x55])
GOODBYE = bytes([0xBB, 0x77, 0x99, 0x10, 0x99, 0x77, 0x00, 0x55])
SILENCE = 4  # segundos sin tramas (pestaña cerrada o colgada) antes de apagar y soltar la luz


class Bridge:
    available = BleakClient is not None

    def __init__(self):
        self.client, self.off, self.last = None, None, 0.0
        if self.available:
            self.loop = asyncio.new_event_loop()
            threading.Thread(target=self.loop.run_forever, daemon=True).start()
            self._run(self._setup())

    def _run(self, coroutine, timeout=30):
        return asyncio.run_coroutine_threadsafe(coroutine, self.loop).result(timeout)

    async def _setup(self):
        self.lock = asyncio.Lock()
        self.loop.create_task(self._watch())

    @property
    def connected(self):
        return bool(self.client and self.client.is_connected)

    async def _write(self, data):
        await self.client.write_gatt_char(WRITE, data, response=False)

    async def _connect(self, off):
        async with self.lock:
            self.off, self.last = off, time.monotonic()
            if self.connected:
                return
            device = await BleakScanner.find_device_by_filter(lambda d, a: bool(d.name and d.name.startswith("RY-")), timeout=15)
            if not device:
                raise RuntimeError("no encuentro el dongle RY- (¿enchufado y libre?)")
            client = BleakClient(device)
            await client.connect()
            self.client = client
            await asyncio.sleep(0.5)
            await self._write(HANDSHAKE)
            self.last = time.monotonic()

    async def _close(self):
        async with self.lock:
            client = self.client
            if not client:
                return
            try:
                if client.is_connected:
                    await self._write(self.off)  # apagada
                    await asyncio.sleep(0.1)
                    await self._write(GOODBYE)
                    await asyncio.sleep(0.1)
                    await client.disconnect()
            finally:
                self.client = None

    async def _send(self, frame):
        async with self.lock:
            if not self.connected:
                raise RuntimeError("la luz no está conectada")
            await self._write(frame)
            self.last = time.monotonic()

    async def _watch(self):
        while True:
            await asyncio.sleep(1)
            if self.client and time.monotonic() - self.last > SILENCE:
                try:
                    await self._close()
                except Exception:
                    pass

    def connect(self, off):
        self._run(self._connect(off))

    def send(self, frame):
        self._run(self._send(frame), 3)

    def close(self):
        if self.available:
            self._run(self._close(), 8)
