export function gameOverScreen(win: boolean): HTMLElement {
  const o = document.createElement('div')
  o.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(0,0,0,0.6);z-index:50;font:bold 48px sans-serif;color:' +
    (win ? '#7CFC6B' : '#ff7777') + ';'
  o.textContent = win ? 'VÍTĚZSTVÍ' : 'PORÁŽKA'
  const again = document.createElement('button')
  again.textContent = 'Hrát znovu'
  again.style.cssText =
    'margin-left:32px;padding:12px 20px;border:1px solid #6b5a3a;border-radius:8px;background:#3a2f1c;' +
    'color:#f0e6c8;font:18px sans-serif;cursor:pointer;'
  again.onclick = () => location.reload()
  o.append(again)
  return o
}
