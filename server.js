
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(__dirname + "/index.html");
});

const waiting = new Set();
const partners = new Map();

function removeFromQueue(id) {
  waiting.delete(id);
}

function unpair(id, event = "partner-left") {
  removeFromQueue(id);

  const partnerId = partners.get(id);
  if (!partnerId) return;

  partners.delete(id);
  partners.delete(partnerId);

  io.to(partnerId).emit(event);
}

function findPartner(socket) {
  if (partners.has(socket.id)) return;

  removeFromQueue(socket.id);

  let partnerId = null;

  for (const id of waiting) {
    waiting.delete(id);
    if (io.sockets.sockets.has(id) && !partners.has(id)) {
      partnerId = id;
      break;
    }
  }

  if (!partnerId) {
    waiting.add(socket.id);
    socket.emit("waiting");
    return;
  }

  partners.set(socket.id, partnerId);
  partners.set(partnerId, socket.id);

  io.to(socket.id).emit("matched", {
    initiator: true
  });

  io.to(partnerId).emit("matched", {
    initiator: false
  });
}

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("find-partner", () => {
    findPartner(socket);
  });

  socket.on("next", () => {
    unpair(socket.id);
    findPartner(socket);
  });

  socket.on("signal", (message) => {
    const partnerId = partners.get(socket.id);
    if (!partnerId || !message) return;

    if (!["offer", "answer", "ice"].includes(message.type)) {
      return;
    }

    io.to(partnerId).emit("signal", message);
  });

  socket.on("chat-message", (message) => {
    const partnerId = partners.get(socket.id);

    if (
      partnerId &&
      typeof message === "string" &&
      message.trim().length > 0 &&
      message.length <= 2000
    ) {
      io.to(partnerId).emit("chat-message", message.trim());
    }
  });

  socket.on("report", (reason) => {
    console.log("Chat report received:", socket.id);
    unpair(socket.id, "partner-reported");
  });

  socket.on("disconnect", () => {
    unpair(socket.id);
    removeFromQueue(socket.id);
    console.log("User disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("Lollipop Chat server running on port " + PORT);
});
