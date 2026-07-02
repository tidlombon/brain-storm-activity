(function () {
  const PID_KEY = "belbot_activity_pid";
  let pid = localStorage.getItem(PID_KEY);
  if (!pid) {
    pid = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    localStorage.setItem(PID_KEY, pid);
  }

  const wsProto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${wsProto}://${location.host}/activity/ws?role=user&pid=${encodeURIComponent(pid)}`);

  const els = {
    slides: document.querySelectorAll(".slide"),
    form2: document.getElementById("form-page2"),
    input2: document.getElementById("input-page2"),
    list2: document.getElementById("submitted-page2"),
    form3: document.getElementById("form-page3"),
    input3: document.getElementById("input-page3"),
    list3: document.getElementById("submitted-page3"),
    voteList: document.getElementById("vote-list"),
  };

  let myVote = null;

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function showSlide(page) {
    els.slides.forEach((el) => {
      el.classList.toggle("active", Number(el.dataset.page) === page);
    });
  }

  function renderVotes(items) {
    if (!els.voteList) return;
    els.voteList.innerHTML = "";
    if (!items.length) {
      els.voteList.innerHTML = '<div class="cloud-empty">ยังไม่มีไอเดียให้โหวต</div>';
      return;
    }
    const max = Math.max(1, ...items.map((i) => i.votes));
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "vote-option" + (item.text === myVote ? " selected" : "");
      btn.innerHTML = `
        <span class="vote-bar-track"><span class="vote-bar" style="width:${(item.votes / max) * 100}%"></span></span>
        <span class="vote-text">${escapeHtml(item.text)}</span>
        <span class="vote-count">${item.votes}</span>
      `;
      btn.addEventListener("click", () => {
        myVote = item.text;
        ws.send(JSON.stringify({ type: "vote", idea: item.text }));
      });
      els.voteList.appendChild(btn);
    });
  }

  function bindForm(form, input, listEl) {
    if (!form) return;
    const submitted = [];
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      ws.send(JSON.stringify({ type: "submit_word", text }));
      submitted.unshift(text);
      listEl.innerHTML = submitted.map((t) => `<li>${escapeHtml(t)}</li>`).join("");
      input.value = "";
      input.focus();
    });
  }

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type !== "state") return;
    showSlide(msg.current_page);
    renderVotes(msg.ranking);
  });

  bindForm(els.form2, els.input2, els.list2);
  bindForm(els.form3, els.input3, els.list3);
})();
