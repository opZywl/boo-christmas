const LAND = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA/wH8AAAAAAAAAAAAAAAAAAP7///8HgAMcAPAAAAAAAAAAyP7///8B8AMAAOADAAAAAACAv//5//8BQACAB/A/gAMAAADAv/8D/v8AAADgAP//DwEAgQ/g//8f/H8AAB5w/P////8A4f//f/8+/H8AwP/2////////7/////98/McH8P//////////1P////8/+IAD+P//////////4P///wcPcAAA/P////////8/gA///wd+AABg/P7//////78DgAf8/z/+AADgeP///////8ADQAD4////AwDw/P///////8MBAADw////AwDQ/////////8MAAADg//9/BwDA/////////wMAAADA////BgCA/////////wMAAADA//9/AADw/4/3////fwMAAADA//8PAADw+//v////DwEAAADA//8HAADwaP/v////jQEAAACA//8DAADwP/n/////7QEAAAAA//8BAADwH8D/////dQAAAAAA/v8AAADw////////EQAAAAAA/NsAAAD4////////AQAAAAAA/IEAAAD8///v////AAAAAAAA4MEBAAD+////+P//AQAAAAEA4FEDAAD+////+P8/AAAAAAIAwB86AAD+//9/4OMfAQAAAAAAAH8AAAD+//8+4OEPAQAAAAAAAHgAAAD+//8P4IAPAwAAAAAAAGB+AAD+//8fwICOBwAAAAAAAMD/AQD8//8fwIEEBgAAAAAAAAD+BwD4//8PAAHBBgAAAAAAAAD+DwAQ/P8HAMDjAAAAAAAAAAD/DwAA+P8DAIB7CwAAAAAAAID/PwAA+P8BAAD7+QAAAAAAAID//wEA8P8AAAD36zMAAAAAAID//wMA4P8AAAAeoFcAAAAAAAD//wMA4P8AAACwh48BAAAAAAD//wMA4P8AAAAAIBMBAAAAAAD+/wEA4P8JAAAAfAMAAAAAAAD8/wEA8P8OAAAA/gcEAAAAAAD4/wEA8H8OAAAA/weAAAAAAADw/wAA4D8OAADA/w8CAAAAAAD4fwAA4H8GAADg/x8AAAAAAAD4HwAAwB8EAADg/z8AAAAAAAD4HwAAwB8AAADg/z8AAAAAAAD4DwAAgB8AAADA/z8AAAAAAAD4BwAAgAcAAADA4x8gAAAAAAD8AwAAAAAAAAAAgA9gAAAAAAD8AQAAAAAAAAAAAAfgAAAAAAB8AAAAAAAAAAAAAAxwAAAAAAA8AAAAAAAAAAAAAAQ4AAAAAAA8AAAAAAAAAAAAAAAcAAAAAAA+AAAAAAAACAAAAAAAAAAAAACcAQAAAAAAAAAAAAAAAAAAAAA8AAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAABgAAAAAADwAAh//wcAAAAAAAB4AAAAAGD/j/////8AAAAAgAP8AAD4//////////8fAAD+x///AAD+//////////8PAPH///8/APD///////////8DgP////8HePz///////////8HAPz//////P////////////8BH/z/////////////////////////////////////////////////////////////////////';
const COLS = 144;
const STEP = 2.5;
const TOP = 3;
const BOTTOM = 58;
const TAU = Math.PI * 2;

let mask = null;
const land = () => mask || (mask = Uint8Array.from(atob(LAND), (ch) => ch.charCodeAt(0)));

export function drawWorld(canvas, spots, players) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const rows = BOTTOM - TOP;
  const cell = Math.min(w / COLS, h / rows);
  const ox = (w - cell * COLS) / 2;
  const oy = (h - cell * rows) / 2;
  const bits = land();
  ctx.fillStyle = 'rgba(190, 210, 255, 0.3)';
  const dot = Math.max(0.6, cell * 0.33);
  for (let row = TOP; row < BOTTOM; row++) {
    for (let col = 0; col < COLS; col++) {
      const bit = row * COLS + col;
      if (!(bits[bit >> 3] & (1 << (bit & 7)))) continue;
      ctx.beginPath();
      ctx.arc(ox + (col + 0.5) * cell, oy + (row - TOP + 0.5) * cell, dot, 0, TAU);
      ctx.fill();
    }
  }

  const at = (lat, lng) => [ox + ((lng + 180) / STEP) * cell, oy + ((90 - lat) / STEP - TOP) * cell];
  const valid = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng);
  ctx.fillStyle = 'rgba(255, 210, 87, 0.4)';
  for (const s of spots.filter(valid)) {
    const [x, y] = at(s.lat, s.lng);
    ctx.beginPath();
    ctx.arc(x, y, Math.min(cell * 1.6, cell * 0.55 + Math.sqrt(s.players || 1) * cell * 0.35), 0, TAU);
    ctx.fill();
  }
  for (const p of players.filter(valid)) {
    const [x, y] = at(p.lat, p.lng);
    ctx.save();
    ctx.shadowColor = p.me ? '#ff6a80' : '#ffd257';
    ctx.shadowBlur = cell * 2.2;
    ctx.fillStyle = p.me ? '#ff6a80' : '#ffd257';
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.75, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, cell * 0.22);
    ctx.beginPath();
    ctx.arc(x, y, cell * 1.25, 0, TAU);
    ctx.stroke();
  }
}
