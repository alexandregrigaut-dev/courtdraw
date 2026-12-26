// The eye in a password field: shows what was typed, until it is tapped again,
// the form is sent or the page is left. It works on every <div class="pw-field">
// with one password field in it. It only changes the type of the field: the text
// is never read for anything else. Without this file the field works as before.
//
// Used by login.html, and by the account form in the paywall of the app, which
// loads it when that form opens.
(function () {
  if (window.hidePasswords) return;

  var style = document.createElement('style');
  // The field keeps room at its right end, so the text and the browser's own key
  // stay beside the eye. ::-ms-reveal is the eye that Edge brings along.
  style.textContent =
    '.pw-field{position:relative}' +
    '.pw-field input{padding-right:46px!important}' +
    '.pw-field input::-ms-reveal{display:none}' +
    '.pw-eye{position:absolute;right:0;top:50%;transform:translateY(-50%);width:44px;height:44px;margin:0;padding:0;' +
      'display:flex;align-items:center;justify-content:center;background:none;border:0;border-radius:10px;' +
      'color:inherit;opacity:.75;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '.pw-eye:hover,.pw-eye[aria-pressed=true]{opacity:1}' +
    '.pw-eye:focus-visible{outline:2px solid currentColor;outline-offset:-4px;opacity:1}' +
    '.pw-eye svg{width:20px;height:20px;pointer-events:none}' +
    '.pw-eye .slash{display:none}.pw-eye[aria-pressed=true] .slash{display:inline}';
  document.head.appendChild(style);

  function set(input, button, shown) {
    button.setAttribute('aria-pressed', String(shown));
    button.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
    if ((input.type === 'text') === shown) return;
    var used = document.activeElement === input, at = [input.selectionStart, input.selectionEnd, input.selectionDirection || 'none'];
    input.type = shown ? 'text' : 'password';
    if (!used) return;
    // Changing the type can move the cursor, in some browsers only in the next frame.
    function back() {
      if (document.activeElement !== input) input.focus({ preventScroll: true });
      if (input.selectionStart !== at[0] || input.selectionEnd !== at[1]) input.setSelectionRange(at[0], at[1], at[2]);
    }
    back();
    var length = input.value.length;
    requestAnimationFrame(function () { if (document.activeElement === input && input.value.length === length) back(); });
  }

  var all = [].map.call(document.querySelectorAll('.pw-field'), function (field) {
    var input = field.querySelector('input'), button = document.createElement('button');
    button.type = 'button';
    button.className = 'pw-eye';
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>';
    // Without this the field would lose the focus, and an iPhone its keyboard.
    button.addEventListener('mousedown', function (e) { e.preventDefault(); });
    button.addEventListener('click', function () { set(input, button, input.type === 'password'); });
    field.appendChild(button);
    function hide() { set(input, button, false); }
    hide();
    // Before the page takes the form, so that the browser sees a password to save.
    if (input.form) input.form.addEventListener('submit', hide, true);
    return hide;
  });

  window.hidePasswords = function () { all.forEach(function (hide) { hide(); }); };
  window.addEventListener('pageshow', window.hidePasswords);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') window.hidePasswords(); });
})();
