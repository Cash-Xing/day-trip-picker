// 事件（二）：我的行程。備註、蓋戳章和刪除，改了就馬上存檔；畫面由 js/ui/my-trips.js 產生
const deleteTripModalEl = document.querySelector('#deleteTripModal')
const tripStatusEl = document.querySelector('#tripStatus')

// 存檔：成功回傳 true；失敗時在 statusEl 顯示提示並回傳 false
function updateTrips(trips, statusEl = tripStatusEl) {
	try {
		saveTrips(trips)
		showNotice(tripStatusEl, '')
		return true
	} catch (err) {
		console.error(err)
		showNotice(statusEl, '這次的變更存不進瀏覽器，可能是空間已滿或停用了儲存功能。', 'danger')
		return false
	}
}

// 修改其中一筆行程，例如 changeTrip(id, { visited: true })
function changeTrip(id, changes) {
	return updateTrips(getTrips().map((trip) => (trip.id === id ? { ...trip, ...changes } : trip)))
}

// 行程卡片是動態產生的，所以監聽外層（事件委派）
// 備註：邊打邊存，不重新產生卡片，游標才不會跑掉
tripListEl.addEventListener('input', (e) => {
	if (e.target.dataset.action !== 'note') return
	changeTrip(e.target.closest('.trip-card').dataset.id, { note: e.target.value })
})

// 去過了：重新產生卡片後，把焦點放回同一個戳章；蓋上去時播放動畫
tripListEl.addEventListener('change', (e) => {
	if (e.target.dataset.action !== 'visited') return
	const { id } = e.target
	changeTrip(e.target.closest('.trip-card').dataset.id, { visited: e.target.checked })
	renderTrips(getTrips())
	const input = document.getElementById(id)
	input?.focus()
	if (input?.checked) playStamp(input.nextElementSibling)
})

// 刪除：先打開確認視窗，按下「刪除」才真的刪掉
let deletingId = null // 正在確認要不要刪除的行程

tripListEl.addEventListener('click', (e) => {
	if (e.target.dataset.action !== 'delete') return
	deletingId = e.target.closest('.trip-card').dataset.id
	const trip = getTrips().find((item) => item.id === deletingId)
	if (!trip) {
		renderTrips(getTrips()) // 已經在別的分頁刪掉了
		return
	}
	document.querySelector('#deleteTripText').textContent = `${formatTripDate(trip.date)}：${trip.stops.map((stop) => stop.name).join('、')}`
	bootstrap.Modal.getOrCreateInstance(deleteTripModalEl).show()
})

document.querySelector('#confirmDeleteBtn').addEventListener('click', () => {
	if (updateTrips(getTrips().filter((trip) => trip.id !== deletingId))) renderTrips(getTrips())
	bootstrap.Modal.getInstance(deleteTripModalEl).hide()
})

// 確認視窗關閉後：取消就回到原本的刪除按鈕，刪掉了就回到標題
deleteTripModalEl.addEventListener('hidden.bs.modal', () => {
	const deleteBtn = tripListEl.querySelector(`[data-id="${deletingId}"] [data-action="delete"]`)
	const target = deleteBtn || document.querySelector('#tripsTitle')
	target.focus({ preventScroll: true })
})

// 在另一個分頁改了行程，這裡也跟著更新
window.addEventListener('storage', (e) => {
	if (e.key === TRIPS_KEY) renderTrips(getTrips())
})
