(function () {
  'use strict';
  const experiences = ['Just getting started','Enthusiast','Experienced hobbyist','Professional photographer','Other'];
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function validate(input) {
    if (!input || typeof input !== 'object') return null;
    if (input.website) return null;
    if (typeof input.name !== 'string' || typeof input.email !== 'string' || typeof input.experience !== 'string' || typeof input.feedback !== 'string' || input.consent !== true) return null;
    const name=input.name.trim(), email=input.email.trim(), feedback=input.feedback.trim();
    if (name.length<1 || name.length>100 || /[\x00-\x1f\x7f]/.test(name) || email.length>254 || !emailPattern.test(email) || !experiences.includes(input.experience) || feedback.length>1000) return null;
    return {name,email,experience:input.experience,feedback,consent:true,website:''};
  }
  async function submitBeta(input, fetcher, endpoint, timeout=15000) {
    const body=validate(input);
    if (!body) throw new Error('validation');
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),timeout);
    try {
      const response=await fetcher(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:ctrl.signal});
      if (!response.ok) throw new Error('transport');
      const json=await response.json();
      if (!json || json.ok!==true) throw new Error('unconfirmed');
      return true;
    } finally {clearTimeout(timer)}
  }
  function init() {
    const form=document.getElementById('beta-form'), fields=document.getElementById('beta-fields'), button=document.getElementById('beta-submit'), badge=document.getElementById('beta-availability'), note=document.getElementById('beta-preview-note'), result=document.getElementById('beta-result');
    if(!form || !fields || !button || !badge || !note || !result) return;
    const cfg=window.INCREDICAM_BETA_CONFIG || {};
    const active=cfg.enabled===true && (cfg.endpoint==='/api/beta'||(typeof cfg.endpoint==='string' && /^https:\/\/[^\s]+\/api\/beta$/.test(cfg.endpoint))) && location.protocol==='https:';
    function status(message,state){result.textContent=message;result.dataset.state=state||''}
    if(active){fields.disabled=false;badge.textContent='Requests open';note.textContent='Submit your request here. You will stay on this website.'}
    let submitting=false;
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!active || submitting) return;
      if(!form.reportValidity())return;
      const data=new FormData(form);
      const payload={name:String(data.get('name')||''),email:String(data.get('email')||''),experience:String(data.get('experience')||''),feedback:String(data.get('feedback')||''),website:String(data.get('website')||''),consent:data.get('consent')==='yes'};
      if(!validate(payload)){status('Please check your details and confirm consent.','error');return}
      submitting=true;fields.disabled=true;button.textContent='Sending…';status('Sending your request…','pending');
      try{await submitBeta(payload,fetch,cfg.endpoint);form.reset();status('Request received. Thank you for your interest in IncrediCam. We may contact you if a beta place becomes available.','success')}
      catch{status('We could not confirm your request. Your entries are still here. Please wait before retrying; a repeated request may create a duplicate.','error')}
      finally{submitting=false;fields.disabled=false;button.textContent='Request beta access'}
    });
  }
  if(typeof module!=='undefined'&&module.exports) module.exports={validate,submitBeta};
  if(typeof document!=='undefined') init();
})();
