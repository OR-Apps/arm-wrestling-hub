// Local browser QA for the design artifact, using Node's experimental WebSocket.
// No packages installed, no original projects edited, no external network needed.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const inspectReference = process.argv.includes('--inspect-reference');
const preview = path.resolve(__dirname, '../design-preview');
const profile = fs.mkdtempSync(path.join(preview, '.cdp-'));
assert.ok(profile.startsWith(preview + path.sep));
const child = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--disable-gpu', '--disable-extensions', '--disable-background-networking',
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  ...(inspectReference ? [] : ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost']),
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], {windowsHide:true, stdio:'ignore'});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
async function run() {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let attempt=0; attempt<100 && !fs.existsSync(portFile); attempt++) await pause(100);
  const port = fs.readFileSync(portFile,'utf8').split('\n')[0];
  const targets = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket = new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let sequence=0;
  const pending=new Map(),exceptions=[],externalRequests=[];
  socket.addEventListener('message',event=>{
    const data=JSON.parse(event.data);
    if(data.id){const promise=pending.get(data.id);pending.delete(data.id);if(promise)(data.error?promise.reject(new Error(JSON.stringify(data.error))):promise.resolve(data.result));}
    if(data.method==='Runtime.exceptionThrown')exceptions.push(data.params.exceptionDetails.text);
    if(data.method==='Network.requestWillBeSent' && /^https?:/.test(data.params.request.url))externalRequests.push(data.params.request.url);
  });
  function call(method,params={}){const id=++sequence;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
  async function evaluate(expression){const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));return result.result.value;}
  await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1536,height:1120,deviceScaleFactor:1,mobile:false});
  if (inspectReference) {
    await call('Page.navigate',{url:'https://www.aersarm.com/tournament/2026-10-24-2026-arizona-state-fair-armwrestling-championship'});
    await pause(8000);
    await evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Continue as guest")?.click();Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="176")?.click()');
    await pause(1200);
    await evaluate('document.querySelector("canvas,svg[viewBox]")?.scrollIntoView({block:"center"})');
    const output=path.join(__dirname,'references');fs.mkdirSync(output,{recursive:true});
    fs.writeFileSync(path.join(output,'aers-rendered.txt'),await evaluate('document.body.innerText'));
    const metrics=await call('Page.getLayoutMetrics');
    const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:1536,height:Math.min(3000,Math.ceil(metrics.cssContentSize.height)),scale:1}});
    fs.writeFileSync(path.join(output,'aers-reference.png'),Buffer.from(screenshot.data,'base64'));
    console.log(JSON.stringify({title:await evaluate('document.title'),text:await evaluate('document.body.innerText.slice(0,16000)'),exceptions},null,2));
    await call('Browser.close');return;
  }
  await call('Page.navigate',{url:pathToFileURL(path.join(preview,'index.html')).href});
  for(let n=0;n<50 && !(await evaluate('document.readyState === "complete" && typeof showView === "function"'));n++)await pause(100);
  async function capture(name,selector=null){await pause(100);let options={format:'png',captureBeyondViewport:false};if(selector){const clip=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);options={format:'png',captureBeyondViewport:true,clip};}const result=await call('Page.captureScreenshot',options);fs.writeFileSync(path.join(preview,name+'.png'),Buffer.from(result.data,'base64'));}
  const checks={};
  assert.equal(await evaluate('document.body.classList.contains("dark")'),true);checks.default_appearance='dark';
  assert.equal(await evaluate('document.querySelector(".workspace strong").textContent'),'Ozark Mountain Arm Wrestling');checks.demo_promoter='Ozark Mountain Arm Wrestling';
  await evaluate('showView("dashboard")');await capture('dashboard');
  await evaluate('showView("operations")');assert.equal(await evaluate('document.querySelector("#view-operations").hidden'),false);
  await evaluate('document.querySelector("[data-winner]").click()');assert.equal(await evaluate('document.querySelector("#result-dialog").open'),true);
  await evaluate('document.querySelector("#confirm-result").click()');assert.match(await evaluate('document.querySelector("#table-one-footer").textContent'),/Demo winner/);
  await evaluate('document.querySelector("#toast").hidden=true');await capture('operations');checks.navigation_and_demo_winner='passed';
  await evaluate('document.querySelector("#theme").click()');assert.equal(await evaluate('document.body.classList.contains("dark")'),false);
  await capture('light');await evaluate('document.querySelector("#theme").click()');await capture('dark');checks.theme_toggle='passed';
  await call('Emulation.setDeviceMetricsOverride',{width:1720,height:1120,deviceScaleFactor:1,mobile:false});
  await evaluate('document.querySelector("[data-tab=brackets]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".draw-node").length'),15);
  const scenarios=await evaluate(`(()=>{const result=[];for(const reset of [false,true])for(const completed of [false,true]){document.querySelector('#reset-scenario').checked=reset;document.querySelector('#completed-scenario').checked=completed;renderBracket();const matches=bracketSnapshot(),byId=new Map(matches.map(m=>[m.id,m])),losses=Object.fromEntries(Object.keys(bracketNames).map(p=>[p,0]));for(const m of matches)if(m.winner)losses[participantFrom(m,'loser')]++;const paths=fixtureEdges.every(([s,d,slot,kind])=>d===15&&!reset||participantFrom(byId.get(s),kind)===byId.get(d)['p'+slot]);result.push({reset,completed,paths,decisions:matches.filter(m=>m.winner).length,losses,championCorrect:!completed||Object.entries(losses).every(([p,n])=>p==='a'?n<2:n===2)});}document.querySelector('#reset-scenario').checked=false;document.querySelector('#completed-scenario').checked=false;renderBracket();return result;})()`);
  for(const scenario of scenarios){assert.equal(scenario.paths,true);assert.equal(scenario.championCorrect,true);assert.equal(scenario.decisions,scenario.completed?(scenario.reset?15:14):(scenario.reset?14:13));}
  checks.double_elimination_fixture={scenarios:scenarios.length,edge_routing:'passed',match_and_loss_counts:'passed'};
  await evaluate('document.querySelector("[data-trace=a]").click()');assert.ok(await evaluate('document.querySelectorAll(".draw-node.traced").length')>=4);
  await evaluate('document.querySelector("#clear-bracket-trace").click();document.querySelector("#show-loss-paths").click()');assert.ok(await evaluate('document.querySelectorAll(".loss-edge").length')>2);
  await evaluate('document.querySelector("#show-loss-paths").click()');
  await capture('brackets','#operations-brackets');
  await evaluate('document.querySelector("#reset-scenario").click()');await capture('bracket-reset','#operations-brackets');
  await evaluate('document.querySelector("#completed-scenario").click()');assert.equal(await evaluate('document.querySelector("#bracket-podium").hidden'),false);await capture('bracket-results','#operations-brackets');
  await evaluate('document.querySelector("[data-presentation=list]").click()');assert.equal(await evaluate('document.querySelector("#bracket-list").hidden'),false);
  await evaluate('document.querySelector("[data-presentation=graph]").click();document.querySelector("[data-hand=Left]").click()');assert.match(await evaluate('document.querySelector("#draw-title").textContent'),/Left hand/);
  await evaluate('document.querySelector("[data-hand=Right]").click();document.querySelector("#reset-scenario").checked=false;document.querySelector("#completed-scenario").checked=false;renderBracket()');checks.bracket_views_trace_filters_and_podium='passed';
  await call('Emulation.setDeviceMetricsOverride',{width:1536,height:1120,deviceScaleFactor:1,mobile:false});
  await evaluate('showView("signup")');
  assert.equal(await evaluate('Boolean(document.querySelector(".social-buttons").compareDocumentPosition(document.querySelector("#signup-form")) & Node.DOCUMENT_POSITION_FOLLOWING)'),true);
  assert.equal(await evaluate('document.querySelectorAll(".social-buttons img").length'),3);
  assert.equal(await evaluate('Array.from(document.querySelectorAll(".social-buttons img")).every(img=>img.complete&&img.naturalWidth>0)'),true);checks.social_signin_first_with_local_icons='passed';
  await evaluate('document.querySelector("#display-name").value="Sample Athlete";document.querySelector("#email").value="sample@example.invalid";document.querySelector("#cell-phone").value="5550123456";document.querySelector("#password").value="example-passphrase";document.querySelector("#confirm-password").value="different-passphrase";document.querySelector("#signup-form").requestSubmit()');
  assert.equal(await evaluate('document.querySelector("#confirm-password").validity.customError'),true);
  await evaluate('document.querySelector("#confirm-password").value="example-passphrase";document.querySelector("#confirm-password").dispatchEvent(new Event("input"));document.querySelector("#signup-form").requestSubmit()');
  assert.equal(await evaluate('document.querySelector("#password").value'),'');
  assert.match(await evaluate('document.querySelector("#toast").textContent'),/not sent or saved/);
  await evaluate('document.querySelector("#toast").hidden=true;document.activeElement.blur()');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await capture('signup');checks.signup_confirmation_and_discard='passed';
  const decoderURL=pathToFileURL(path.join(__dirname,'vendor/jsQR.js')).href;
  await evaluate(`new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=${JSON.stringify(decoderURL)};script.onload=resolve;script.onerror=reject;document.head.appendChild(script);})`);
  await evaluate('document.querySelector("#open-registration-share").click()');assert.equal(await evaluate('document.querySelector("#operations-share").hidden'),false);
  const originalShareState=await evaluate('({url:registrationShareState.url,title:registrationShareState.title,organizer:registrationShareState.organizer,details:registrationShareState.details})');
  assert.equal(await evaluate('(()=>{const c=registrationQRCanvas(6),image=c.getContext("2d").getImageData(0,0,c.width,c.height);return jsQR(image.data,c.width,c.height).data})()'),originalShareState.url);
  assert.equal(await evaluate('document.querySelector("#poster-link-warning").hidden'),false);
  await evaluate('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async value=>window.__copiedRegistrationLink=value}});Object.defineProperty(navigator,"share",{configurable:true,value:async value=>window.__sharedRegistrationLink=value});');
  await evaluate('copyRegistrationLink()');assert.equal(await evaluate('window.__copiedRegistrationLink'),originalShareState.url);
  await evaluate('shareRegistrationLink()');assert.equal(await evaluate('window.__sharedRegistrationLink.url'),originalShareState.url);
  await evaluate('Object.defineProperty(navigator,"share",{configurable:true,value:undefined});window.__copiedRegistrationLink=null;shareRegistrationLink()');assert.equal(await evaluate('window.__copiedRegistrationLink'),originalShareState.url);
  await evaluate('window.__originalAnchorClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){window.__qrDownload={name:this.download,url:this.href}};downloadRegistrationQR("png")');
  assert.equal(await evaluate('window.__qrDownload.name'),'tournament-registration-qr.png');assert.match(await evaluate('window.__qrDownload.url'),/^data:image\/png/);
  assert.equal(await evaluate('(()=>{const c=registrationQRCanvas(),image=c.getContext("2d").getImageData(0,0,c.width,c.height);return jsQR(image.data,c.width,c.height).data})()'),originalShareState.url);
  await evaluate('downloadRegistrationQR("svg");HTMLAnchorElement.prototype.click=window.__originalAnchorClick');assert.equal(await evaluate('window.__qrDownload.name'),'tournament-registration-qr.svg');
  assert.equal(await evaluate('new Promise((resolve,reject)=>{const url=URL.createObjectURL(new Blob([registrationShareState.svg],{type:"image/svg+xml"})),img=new Image();img.onload=()=>{const c=document.createElement("canvas");c.width=c.height=512;const ctx=c.getContext("2d");ctx.drawImage(img,0,0,512,512);const pixels=ctx.getImageData(0,0,512,512),decoded=jsQR(pixels.data,512,512);URL.revokeObjectURL(url);resolve(decoded?.data)};img.onerror=reject;img.src=url})'),originalShareState.url);
  const customURL='https://usarmwrestling.com/tournament-results';
  await evaluate(`document.querySelector('#share-custom-url').value=${JSON.stringify(customURL)};document.querySelector('#share-link-form').requestSubmit()`);
  assert.equal(await evaluate('registrationShareState.url'),customURL);assert.equal(await evaluate('document.querySelector("#poster-link-warning").hidden'),true);
  assert.equal(await evaluate('(()=>{const c=registrationQRCanvas(6),image=c.getContext("2d").getImageData(0,0,c.width,c.height);return jsQR(image.data,c.width,c.height).data})()'),customURL);
  for(const invalidURL of ['javascript:alert(1)','http://example.com/register','https://user:secret@example.com/register']){assert.equal(await evaluate(`(()=>{try{parseRegistrationURL(${JSON.stringify(invalidURL)});return false}catch{return true}})()`),true);}
  await evaluate(`Object.assign(registrationShareState,${JSON.stringify(originalShareState)});renderRegistrationShare();document.querySelector('#customize-registration-share').open=false;document.querySelector('#toast').hidden=true;document.activeElement.blur()`);
  await capture('share','#operations-share');
  await evaluate('window.__originalPrint=window.print;window.print=()=>{window.__printRequested=true};document.querySelector("#print-registration-flyer").click();window.print=window.__originalPrint');assert.equal(await evaluate('window.__printRequested'),true);
  await call('Emulation.setEmulatedMedia',{media:'print'});
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".layout")).display'),'none');assert.equal(await evaluate('getComputedStyle(document.querySelector("#registration-poster")).display'),'block');
  await capture('registration-flyer','#registration-poster');await call('Emulation.setEmulatedMedia',{media:''});
  checks.registration_sharing={independent_qr_decode:'passed: default, custom, PNG and SVG',copy_and_native_share:'passed with stubs; nothing sent',no_native_share_fallback:'passed',downloads:'PNG and SVG actions passed',unsafe_urls:'rejected',print_layout:'passed; example warning visible; staff UI excluded',live_endpoint:'not provisioned; example URL clearly labeled'};
  await evaluate('showView("signup")');
  await call('Emulation.setDeviceMetricsOverride',{width:430,height:1120,deviceScaleFactor:1,mobile:true});
  await capture('mobile');
  checks.mobile_layout=await evaluate('({viewport:innerWidth,page:document.documentElement.scrollWidth,mobileNavigation:getComputedStyle(document.querySelector(".mobile-nav")).display})');
  assert.ok(checks.mobile_layout.page<=checks.mobile_layout.viewport,'Mobile page overflows horizontally');
  assert.notEqual(checks.mobile_layout.mobileNavigation,'none');
  await evaluate('document.querySelector("#open-registration-share").click()');
  checks.mobile_sharing=await evaluate('({viewport:innerWidth,page:document.documentElement.scrollWidth})');assert.ok(checks.mobile_sharing.page<=checks.mobile_sharing.viewport);await capture('mobile-share');
  await evaluate('showView("operations");document.querySelector("[data-tab=brackets]").click()');
  checks.mobile_bracket=await evaluate('({viewport:innerWidth,page:document.documentElement.scrollWidth,canvas:document.querySelector(".draw-scroll").scrollWidth,scrollArea:document.querySelector(".draw-scroll").clientWidth})');
  assert.ok(checks.mobile_bracket.page<=checks.mobile_bracket.viewport);assert.ok(checks.mobile_bracket.canvas>checks.mobile_bracket.scrollArea);
  await capture('mobile-brackets');
  checks.javascript_exceptions=exceptions;checks.external_requests=externalRequests;
  assert.deepEqual(exceptions,[]);assert.deepEqual(externalRequests,[]);
  fs.writeFileSync(path.join(__dirname,'preview-results.json'),JSON.stringify(checks,null,2)+'\n');
  console.log(JSON.stringify(checks,null,2));
  await call('Browser.close');
}
const timeout=setTimeout(()=>{child.kill();process.exit(1);},45000);
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  clearTimeout(timeout);if(socket)socket.close();child.kill();await pause(500);
  try{fs.rmSync(profile,{recursive:true,force:true});}catch{/* A renderer may still be closing; clean the checked path afterward. */}
});
