/* ClipForAI Pro Checkout Config — swap checkoutUrl with your live LemonSqueezy or Gumroad checkout link */
(function () {
  "use strict";

  const PRO_SITE_CONFIG = {
    // Paste your LemonSqueezy / Gumroad / Creem checkout URL here to start accepting live card/PayPal payments:
    checkoutUrl: "",
    earlyBirdPrice: "$12",
    regularPrice: "$19",
    supportEmail: "support@clipforai.app",
  };

  window.CLIPFORAI_PRO_SITE = PRO_SITE_CONFIG;

  function wireCheckoutButtons() {
    const buttons = document.querySelectorAll("[data-pro-checkout]");
    if (!buttons.length) return;
    const notice = document.getElementById("pro-checkout-notice");
    for (const btn of buttons) {
      if (PRO_SITE_CONFIG.checkoutUrl) {
        btn.href = PRO_SITE_CONFIG.checkoutUrl;
        btn.target = "_blank";
        btn.rel = "noopener noreferrer";
      } else {
        btn.href = `mailto:${PRO_SITE_CONFIG.supportEmail}?subject=${encodeURIComponent("ClipForAI Pro Early Bird ($12 Lifetime License)")}&body=${encodeURIComponent("Hi! I'd like to grab the $12 Early Bird Lifetime license for ClipForAI Pro.")}`;
        btn.addEventListener("click", () => {
          if (notice) notice.hidden = false;
        });
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireCheckoutButtons);
  } else {
    wireCheckoutButtons();
  }
})();
