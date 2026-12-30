// 開放時間：某一天有沒有開、是不是傍晚後才適合去（只負責判斷，不處理畫面）
const DAY_NAMES = ['週日', '週一', '週二', '週三', '週四', '週五', '週六']
const EVENING_START = toMinutes('16:00') // 這個時間以後才開的，算傍晚型的景點

// 時間換成從 0 點開始的分鐘數，例如 09:30 → 570，才能比較早晚
function toMinutes(time) {
	const [hours, minutes] = time.split(':').map(Number)
	return hours * 60 + minutes
}

// 把「09:00-12:00、13:30-17:00」拆成一段一段；跨過午夜的（例如 17:00-01:00），結束時間加一天
function parsePeriods(text) {
	if (!text) return []
	return text.split('、').map((period) => {
		const [start, end] = period.split('-').map(toMinutes)
		return { start, end: end > start ? end : end + 24 * 60 }
	})
}

// 把當天的開放時間放進每個景點的 today
// text：'09:00-17:00' 是開放時段，'' 是公休，null 是官方沒有提供
// mayBeClosed：沒有資料的室內展館，週一可能公休，所以不主動推薦
function setSpotsHours(spots, date) {
	const day = new Date(`${date}T00:00:00`)
	const weekday = day.getDay()
	spots.forEach((spot) => {
		// offFirst 是「每月第一個星期幾」不開放，例如 1 是第一個星期一
		const isMonthlyOff = spot.offFirst === weekday && day.getDate() <= 7
		const text = isMonthlyOff ? '' : (spot.open?.[weekday] ?? null)
		spot.today = {
			dayName: DAY_NAMES[weekday],
			text,
			periods: parsePeriods(text),
			mayBeClosed: text === null && spot.indoor && weekday === 1,
		}
	})
}

function isClosedToday(spot) {
	return spot.today?.text === ''
}

// 夜市、夜景，或當天傍晚才開的景點：只適合當最後一站
function isEvening(spot) {
	if (spot.night) return true
	const periods = spot.today?.periods || []
	return periods.length > 0 && periods.every(({ start }) => start >= EVENING_START)
}
