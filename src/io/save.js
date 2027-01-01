/* Hands a file to the user. In the browser it is simply saved; in a page on claude.ai that is not allowed, and the frame around it does it. Gives whether it has been handed over */
export async function save(name, blob) {
  const frame = window.claude?.use && await window.claude.use('downloads');
  if (frame) {
    try { await frame.save({ filename: name, data: blob }); return true; } catch (e) { if (e?.code === 'declined') return false; throw Error(e?.code || e?.message || 'save'); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
