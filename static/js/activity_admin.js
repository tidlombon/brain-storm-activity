(function () {
  const wsProto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${wsProto}://${location.host}/activity/ws?role=admin`);

  const els = {
    participantCounts: document.querySelectorAll("[data-participant-count]"),
    slides: document.querySelectorAll(".slide"),
    cloud2: document.getElementById("cloud-page2"),
    cloud3: document.getElementById("cloud-page3"),
    ranking: document.getElementById("ranking-list"),
    prevBtn: document.getElementById("btn-prev"),
    nextBtn: document.getElementById("btn-next"),
    resetBtn: document.getElementById("btn-reset"),
    joinUrl: document.getElementById("join-url"),
  };

  const palette = ["#7c8cff", "#e0607a", "#8a8fff", "#c86bd6", "#5fb3d9"];

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function showSlide(page) {
    els.slides.forEach((el) => {
      el.classList.toggle("active", Number(el.dataset.page) === page);
    });
    els.prevBtn.disabled = page <= 1;
    els.nextBtn.disabled = page >= 4;
  }

  function renderCloud(container, items) {
    if (!container) return;
    container.innerHTML = "";
    if (!items.length) {
      container.innerHTML = '<div class="cloud-empty">รอคำตอบจากผู้เข้าร่วม...</div>';
      return;
    }
    const max = items[0].value;
    const min = items[items.length - 1].value;
    items.forEach((item, i) => {
      const span = document.createElement("span");
      const ratio = max === min ? 1 : (item.value - min) / (max - min);
      span.textContent = item.text;
      span.style.fontSize = `${18 + ratio * 54}px`;
      span.style.color = palette[i % palette.length];
      span.title = `${item.value} ครั้ง`;
      container.appendChild(span);
    });
  }

  function renderRanking(container, items) {
    if (!container) return;
    container.innerHTML = "";
    if (!items.length) {
      container.innerHTML = '<div class="cloud-empty">ยังไม่มีไอเดียจากข้อก่อนหน้า</div>';
      return;
    }
    const max = Math.max(1, ...items.map((i) => i.votes));
    items.forEach((item, i) => {
      const row = document.createElement("div");
      row.className = "rank-row";
      row.innerHTML = `
        <div class="rank-label">${escapeHtml(item.text)}</div>
        <div class="rank-track"><div class="rank-bar" style="width:${(item.votes / max) * 100}%; background:${palette[i % palette.length]}"></div></div>
        <div class="rank-votes">${item.votes}</div>
      `;
      container.appendChild(row);
    });
  }

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type !== "state") return;
    els.participantCounts.forEach((el) => (el.textContent = msg.participant_count));
    showSlide(msg.current_page);
    renderCloud(els.cloud2, msg.page2_cloud);
    renderCloud(els.cloud3, msg.page3_cloud);
    renderRanking(els.ranking, msg.ranking);
  });

  els.nextBtn.addEventListener("click", () => ws.send(JSON.stringify({ type: "next" })));
  els.prevBtn.addEventListener("click", () => ws.send(JSON.stringify({ type: "prev" })));
  els.resetBtn?.addEventListener("click", () => {
    if (confirm("รีเซ็ตกิจกรรมทั้งหมด?")) ws.send(JSON.stringify({ type: "reset" }));
  });

  if (els.joinUrl) {
    const joinUrl = `${location.origin}/activity`;
    els.joinUrl.textContent = joinUrl.replace(/^https?:\/\//, "");
    if (window.QRCode) {
      new QRCode(document.getElementById("qrcode"), {
        text: joinUrl,
        width: 140,
        height: 140,
        colorDark: "#000000",
        colorLight: "#ffffff",
      });
    }
  }
})();
