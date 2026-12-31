(() => {
  'use strict'
  const q = id => document.getElementById(id)
  const input = q('access'), btn = q('submit'), status = q('info')
  q('show').onclick = () => {
    const show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    q('show').setAttribute('aria-pressed', String(show))
    q('show').setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль')
    q('slash').setAttribute('visibility', show ? 'visible' : 'hidden')
  }
  let payload
  async function unlock(password) {
    if (!payload) {
      status.textContent = 'Загружаю макеты…'
      const response = await fetch('./preview.bin', {credentials:'omit',cache:'no-cache',referrerPolicy:'no-referrer'})
      if (!response.ok) throw new Error('download')
      payload = new Uint8Array(await response.arrayBuffer())
    }
    status.textContent = 'Проверяю пароль…'
    const material = await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
    const k = await crypto.subtle.deriveKey({name:'PBKDF2',salt:payload.slice(0,16),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt'])
    return crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(16,28)},k,payload.subarray(28))
  }
  async function display(bytes) {
    const offset=4+new DataView(bytes).getUint32(0)
    const meta=JSON.parse(new TextDecoder().decode(bytes.slice(4,offset)))
    const urls={}
    for(const [name, type, start, length] of meta.files) {
      urls[name]=URL.createObjectURL(new Blob([new Uint8Array(bytes,offset+start,length)],{type}))
    }
    const css = meta.css.replace(/url\((assets\/[^)]+)\)/g,(_,file)=>'url('+urls[file]+')')
    const sheet=URL.createObjectURL(new Blob([css],{type:'text/css'}))
    const body = '<div id="app"></div><dialog id="modal"></dialog>'
    const frame = '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><link rel="stylesheet" href="'+sheet+'"><body>'+body+'<script>window.fvlsEmbedded=true;window.fvlsMedia='+JSON.stringify(urls)+'</script>'+meta.scripts.map(n=>'<script src="'+urls[n]+'"></script>').join('')+'</body></html>'
    window.fvlsFrame=URL.createObjectURL(new Blob([frame],{type:'text/html;charset=utf-8'}))
    window.fvlsMedia=urls
    document.querySelector('link[rel=icon]').href=urls['assets/waves.svg']
    const style=document.createElement('style')
    style.textContent=css
    document.head.append(style)
    q('entry-css').remove()
    document.body.innerHTML=body
    for(const n of meta.scripts){
      await new Promise((ok,fail)=>{
        const el=document.createElement('script')
        el.src=urls[n];el.onload=ok;el.onerror=fail
        document.head.appendChild(el)
      })
    }
  }
  q('unlock').onsubmit = async e => {
    e.preventDefault()
    if(btn.disabled)return
    status.className=''
    btn.disabled=true
    try {
      const bytes=await unlock(input.value.trim())
      input.value=''
      payload=null
      await display(bytes)
    } catch(error) {
      status.className='error'
      status.textContent=error.name==='OperationError'?'Пароль не подошёл. Проверьте его и попробуйте ещё раз.':'Не удалось открыть макеты. Проверьте соединение и повторите попытку.'
      btn.disabled=false
      input.focus()
    }
  }
})()
