export function confirmOwner():Promise<{password:string,code:string}|null> {
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog')
    dialog.className='owner-confirm'
    dialog.setAttribute('aria-label','Confirm changes')
    dialog.innerHTML=`<form method="dialog">
      <h2>Confirm changes</h2><p>Use a fresh code. If you just signed in, wait for the next one.</p>
      <label>Owner password<input type="password" required maxlength="200" autocomplete="current-password"></label>
      <label>Authenticator or recovery code<input type="password" autocomplete="one-time-code" pattern="[0-9]{6}|[a-fA-F0-9]{32}" required></label>
      <button class="btn" value="save">Confirm</button> <button type="button">Cancel</button></form>`
    dialog.querySelector<HTMLButtonElement>('button[type=button]')!.onclick=()=>dialog.close()
    dialog.onclose=()=>{
      const [password,code]=dialog.querySelectorAll('input')
      resolve(dialog.returnValue==='save'?{password:password.value,code:code.value}:null)
      dialog.querySelector('form')!.reset()
      dialog.remove()
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}
