// Signing up from the sign-in screen: first the access password, then a name and a new password. The script in the vault owner's
// account checks both and keeps them; nothing of either is in the site. Who signed up works like Abby, with a password of their own.
const WHY = { access: 'That access password is not right.', wait: 'Too many wrong tries. Wait ten minutes and try again.', taken: 'That name is taken. If it is yours, go back and sign in with it.', key: 'New profiles cannot be made yet. The script needs its update first.' };
const SHOW = (what) => `<label class="check"><input type="checkbox" data-act="peek"><span>Show ${what}</span></label>`;

// ask(body): sends a request to the script. enter(name, reply): goes on as after signing in. blocked(): why this device cannot switch now, or ''
export function join({ $, acts, forms, ask, enter, blocked, back }) {
  let access = '';
  const button = '<button type="button" class="link" data-act="join">Create a new profile</button>';

  function step(hail, fields, go) {
    $('.door .hail').textContent = hail;
    $('.door form').outerHTML = `<form data-form="${access ? 'join' : 'access'}" novalidate>${fields}<p class="problem" id="problem" role="alert"></p><button class="btn main">${go}</button><button type="button" class="link" data-act="join-back">Back to sign in</button></form>`;
    $('.door .field').focus();
  }
  acts.join = () => {
    access = '';
    step('Enter the access password to create a profile.', `<input class="field" type="password" name="access" autocomplete="off" placeholder="Access password" aria-label="Access password" aria-describedby="problem">${SHOW('password')}`, 'Continue');
  };
  acts['join-back'] = () => { access = ''; back(); };

  async function send(f, say, body, waiting) { // the reply, or null once the reason is on the screen
    const b = $('.btn.main', f), was = b.textContent;
    b.disabled = true; b.innerHTML = `<span class="spinner"></span>${waiting}`; say('');
    try {
      const r = await ask({ action: 'join', ...body });
      if (!r.error) return r;
      say(WHY[r.error] ?? r.error);
    } catch (e) { say(e.message); }
    b.disabled = false; b.textContent = was;
    return null;
  }
  forms.access = async (f, d, say) => {
    const typed = String(d.get('access'));
    if (!typed) return say('Type the access password.');
    const r = await send(f, say, { access: typed }, 'Checking');
    if (!r || !f.isConnected) return;
    access = typed;
    step('Choose your name and a password of your own.', `<input class="field" name="name" autocomplete="username" maxlength="20" placeholder="Name" aria-label="Name" aria-describedby="problem"><input class="field" type="password" name="password" autocomplete="new-password" placeholder="New password" aria-label="New password" aria-describedby="rule problem"><p class="muted small" id="rule">At least 8 characters.</p>${SHOW('password')}`, 'Create profile');
  };
  forms.join = async (f, d, say) => {
    const name = String(d.get('name')).trim(), password = String(d.get('password')), stop = blocked();
    if (!name) return say('Type your name.');
    if (password.length < 8) return say('The new password needs at least 8 characters.');
    if (stop) return say(stop);
    const r = await send(f, say, { access, name, password }, 'Creating');
    if (r) { access = ''; enter(r.name, r); }
  };
  return { button };
}
