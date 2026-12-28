/* Shown when the vehicle data cannot be read. */
export default function () {
  const m = document.createElement('p'); m.id = 'noData'; m.setAttribute('role', 'alert'); m.append('讀不到車輛資料，請確認網路後再試一次。', Object.assign(document.createElement('button'), { type: 'button', textContent: '重新載入', onclick: () => location.reload() })); document.body.append(m);
}
