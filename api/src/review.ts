// The page I approve comments on. It holds nothing private: the list needs the key.
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Review comments</title>
<style>:root{color-scheme:dark}body{margin:0 auto;max-width:640px;padding:32px 20px;background:#05080e;color:#dfe6ee;font:16px/1.6 system-ui}h1{font-size:26px}li{list-style:none;border-top:1px solid #1f2935;padding:16px 0;overflow-wrap:anywhere}ul{padding:0}p{margin:4px 0 12px;white-space:pre-wrap}time{color:#93a0b0;margin-left:10px;font-size:14px}input{box-sizing:border-box;width:100%;font:inherit;padding:9px 12px;background:#0e141c;color:inherit;border:1px solid #1f2935;border-radius:7px;margin-bottom:10px}button{font:600 15px system-ui;padding:9px 15px;margin-right:8px;border:1px solid #2a3441;border-radius:7px;background:#0e141c;color:inherit;cursor:pointer}button.go{background:#dfe6ee;color:#05080e}</style>
<h1>Review comments</h1><form id="f"><input id="k" type="password" placeholder="Review key" autocomplete="current-password" aria-label="Review key"><button class="go">Open</button></form><p id="n" role="status"></p><ul id="l"></ul>
<script>const $=i=>document.getElementById(i);let key=localStorage.getItem('review-key')||'';
const make=(t,s,c)=>{const e=document.createElement(t);e.textContent=s||'';if(c)e.className=c;return e};
async function ask(body){const r=await fetch('/review',{method:body?'POST':'GET',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:body&&JSON.stringify(body)});if(!r.ok){$('n').textContent=(await r.json()).error;if(r.status===401){localStorage.removeItem('review-key');$('f').hidden=false}return}localStorage.setItem('review-key',key);$('f').hidden=true;draw(await r.json())}
function draw(all){const w=all.filter(c=>!c.shown).length;$('n').textContent=w?w+' waiting':'Nothing waiting';$('l').replaceChildren(...all.map(c=>{const li=make('li'),h=make('b',c.name),r=make('input');r.placeholder='Reply (optional)';r.value=c.reply||'';r.setAttribute('aria-label','Reply');li.append(h,make('time',new Date(c.at).toLocaleString()),make('p',c.text),r);const b=(t,d,k)=>{const e=make('button',t,k);e.onclick=()=>(d!=='delete'||confirm('Delete this for good?'))&&ask({id:c.id,do:d,reply:r.value});li.append(e)};b(c.shown?'Save reply':'Show it','show','go');if(c.shown)b('Hide','hide');b('Delete','delete');return li}))}
$('f').onsubmit=e=>{e.preventDefault();key=$('k').value;ask()};if(key)ask()</script></html>`;

export const reviewPage = () =>
  new Response(PAGE, {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
    },
  });
