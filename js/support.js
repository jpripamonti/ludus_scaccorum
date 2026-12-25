// support.html only: shows the contact address of config.js (supportEmail). Without one the page keeps just the GitHub route.
(function () {
  "use strict";
  var email = String((window.LUDUS_CONFIG && window.LUDUS_CONFIG.supportEmail) || "").trim();
  if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email)) return;
  document.querySelectorAll("[data-support-email]").forEach(function (line) {
    var link = line.querySelector("a");
    link.href = "mailto:" + email;
    link.textContent = email;
    line.hidden = false;
  });
})();
