const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const MAX_USERS = 5;

let users = {};          // socket.id -> username
let messages = [];       // last 3 messages


// Format WhatsApp-style time
function getTime() {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
}

function addMessage(sender, text) {
  messages.push({
    sender,
    text,
    time: getTime()
  });
  if (messages.length > 3) messages.shift();
}

// Serve UI
app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
  <title>Live Chat</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: Arial;
      background: #020617;
      color: white;
      padding: 20px;
    }
    .box {
      max-width: 420px;
      margin: auto;
      background: #111827;
      padding: 20px;
      border-radius: 14px;
    }
    h2 {
      text-align: center;
      margin-bottom: 5px;
    }
    .count {
      text-align: center;
      font-size: 14px;
      color: #94a3b8;
      margin-bottom: 10px;
    }
    .msg {
      max-width: 75%;
      padding: 8px;
      border-radius: 10px;
      margin-bottom: 8px;
      font-size: 14px;
      word-wrap: break-word;
    }
    .left {
      background: #1e293b;
      margin-right: auto;
      text-align: left;
    }
    .right {
      background: #22c55e;
      color: black;
      margin-left: auto;
      text-align: right;
    }
    .system {
      background: transparent;
      color: #facc15;
      text-align: center;
      margin: auto;
      font-size: 13px;
    }
    input {
      width: 100%;
      padding: 10px;
      margin-top: 10px;
      border-radius: 8px;
      border: none;
    }
    .hidden {
      display: none;
    }
    .typing {
      font-size: 13px;
      color: #38bdf8;
      margin-top: 5px;
    }
  </style>
</head>
<body>
  <div class="box">
    <h2>💬 Live Chat</h2>
    <div class="count">Online users: <span id="count">0</span>/5</div>

    <div id="join">
      <input id="nameInput" placeholder="Enter your name" />
      <input id="joinBtn" value="Join Chat" type="button" />
    </div>

    <div id="chat" class="hidden">
      <div id="messages"></div>
      <div class="typing" id="typing"></div>
      <input id="msgInput" placeholder="Type message & press Enter" />
    </div>
  </div>

<script src="/socket.io/socket.io.js"></script>
<script>
  const socket = io();
  let myName = "";

  const joinDiv = document.getElementById("join");
  const chatDiv = document.getElementById("chat");
  const messagesDiv = document.getElementById("messages");
  const typingDiv = document.getElementById("typing");
  const countSpan = document.getElementById("count");

  document.getElementById("joinBtn").onclick = () => {
    const name = document.getElementById("nameInput").value.trim();
    if (name) {
      myName = name;
      socket.emit("join", name);
    }
  };

  socket.on("joined", () => {
    joinDiv.classList.add("hidden");
    chatDiv.classList.remove("hidden");
  });

  socket.on("rejected", (reason) => alert(reason));

  socket.on("messagesUpdate", (msgs) => {
    messagesDiv.innerHTML = "";
    msgs.forEach(m => {
      const div = document.createElement("div");

      if (m.sender === "SYSTEM") {
        div.className = "msg system";
        div.innerText = "[" + m.time + "] " + m.text;
      } else {
        div.className = "msg " + (m.sender === myName ? "right" : "left");
        div.innerText = "[" + m.time + "] " + m.sender + ": " + m.text;
      }

      messagesDiv.appendChild(div);
    });
  });

  socket.on("userCount", (count) => {
    countSpan.innerText = count;
  });

  socket.on("typing", (name) => {
    typingDiv.innerText = name ? name + " is typing..." : "";
  });

  const msgInput = document.getElementById("msgInput");

  let typingTimeout;

msgInput.addEventListener("input", () => {
  socket.emit("typing");

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit("stopTyping");
  }, 1000);
});


  msgInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && msgInput.value.trim()) {
      socket.emit("chatMessage", msgInput.value);
      msgInput.value = "";
      socket.emit("stopTyping");
    }
  });
</script>
</body>
</html>
`);
});

// Socket logic
io.on("connection", (socket) => {

  socket.on("join", (username) => {
    if (Object.keys(users).length >= MAX_USERS) {
      socket.emit("rejected", "Chat is full (max 5 users).");
      socket.disconnect();
      return;
    }

    users[socket.id] = username;
    socket.emit("joined");

    addMessage("SYSTEM", username + " joined the chat");
    io.emit("messagesUpdate", messages);
    io.emit("userCount", Object.keys(users).length);
  });

  socket.on("chatMessage", (text) => {
    const username = users[socket.id];
    if (!username) return;

    
    socket.broadcast.emit("typing","")

    addMessage(username, text);
    io.emit("messagesUpdate", messages);
  });

socket.on("typing", () => {
  const username = users[socket.id];
  if (!username) return;

  socket.broadcast.emit("typing", username);
});

socket.on("stopTyping", () => {
  socket.broadcast.emit("typing", "");
});


  socket.on("disconnect", () => {
    const username = users[socket.id];
    if (username) {
      delete users[socket.id];
      addMessage("SYSTEM", username + " left the chat");
      io.emit("messagesUpdate", messages);
      io.emit("userCount", Object.keys(users).length);
      io.emit("typing", "");
    }
  });
});

server.listen(3000, () => {
  console.log("Live chat server running on port 3000");
});
