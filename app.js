const socket = io();
const $ = id => document.getElementById(id);
const startBtn=$("startBtn"), nextBtn=$("nextBtn"), cameraBtn=$("cameraBtn"), micBtn=$("micBtn"), reportBtn=$("reportBtn");
const localVideo=$("localVideo"), remoteVideo=$("remoteVideo"), messages=$("messages");
let localStream=null, pc=null, paired=false, cameraOn=true, micOn=true, started=false;
const config={iceServers:[{urls:"stun:stun.l.google.com:19302"}]}; // Add a TURN service for reliable production connectivity.

function status(t){$("notice").textContent=t}
function addMessage(text,kind="theirs"){
  const p=document.createElement("p");p.className=kind;p.textContent=(kind==="mine"?"You: ":"Stranger: ")+text;
  messages.appendChild(p);messages.scrollTop=messages.scrollHeight;
}
function closePeer(){
  if(pc){pc.onicecandidate=null;pc.ontrack=null;pc.close();pc=null}
  remoteVideo.srcObject=null;$("remotePlaceholder").style.display="grid";
  paired=false;setChatEnabled(false);reportBtn.disabled=true;
}
function setChatEnabled(v){$("messageInput").disabled=!v;$("sendBtn").disabled=!v}
function sendSignal(type,data){socket.emit("signal",{type,data})}
async function makePeer(initiator){
  closePeer();
  pc=new RTCPeerConnection(config);
  if(localStream)localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
  pc.ontrack=e=>{remoteVideo.srcObject=e.streams[0];$("remotePlaceholder").style.display="none"};
  pc.onicecandidate=e=>{if(e.candidate)sendSignal("ice",e.candidate)};
  if(initiator){
    const offer=await pc.createOffer();await pc.setLocalDescription(offer);sendSignal("offer",offer);
  }
}
async function start(){
  if(started)return;
  try{
    localStream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
    localVideo.srcObject=localStream;$("localPlaceholder").style.display="none";
    started=true;startBtn.disabled=true;nextBtn.disabled=false;cameraBtn.disabled=false;micBtn.disabled=false;
    status("Camera and microphone ready. Finding someone…");
    socket.emit("find-partner");
  }catch(e){status("Camera/microphone permission is needed. Open this site over HTTPS and allow access.");}
}
startBtn.addEventListener("click",start);
nextBtn.addEventListener("click",()=>{closePeer();messages.innerHTML="";status("Finding your next chat…");socket.emit("next")});
cameraBtn.addEventListener("click",()=>{if(!localStream)return;cameraOn=!cameraOn;localStream.getVideoTracks().forEach(t=>t.enabled=cameraOn);cameraBtn.textContent=cameraOn?"Camera off":"Camera on"});
micBtn.addEventListener("click",()=>{if(!localStream)return;micOn=!micOn;localStream.getAudioTracks().forEach(t=>t.enabled=micOn);micBtn.textContent=micOn?"Mic off":"Mic on"});
reportBtn.addEventListener("click",()=>{if(confirm("Report this chat partner and leave the conversation?")){socket.emit("report","inappropriate behaviour");closePeer();status("Report submitted. You have left this chat.");socket.emit("find-partner")}});
$("chatForm").addEventListener("submit",e=>{e.preventDefault();const input=$("messageInput"),v=input.value.trim();if(v&&paired){socket.emit("chat-message",v);addMessage(v,"mine");input.value=""}});
socket.on("waiting",()=>status("Looking for someone… Please wait."));
socket.on("matched",async ({initiator})=>{paired=true;setChatEnabled(true);reportBtn.disabled=false;status("Connected! Say hello 👋");messages.innerHTML="";await makePeer(initiator)});
socket.on("signal",async ({type,data})=>{
  if(!pc)return;
  try{
    if(type==="offer"){await pc.setRemoteDescription(data);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);sendSignal("answer",answer)}
    else if(type==="answer")await pc.setRemoteDescription(data);
    else if(type==="ice"&&data)await pc.addIceCandidate(data);
  }catch(e){console.error("Signaling error",e)}
});
socket.on("chat-message",m=>addMessage(m,"theirs"));
socket.on("partner-left",()=>{closePeer();status("Your chat partner left. Tap Next to meet someone else.")});
socket.on("partner-reported",()=>{closePeer();status("This chat has ended.")});
window.addEventListener("beforeunload",()=>{if(localStream)localStream.getTracks().forEach(t=>t.stop())});
