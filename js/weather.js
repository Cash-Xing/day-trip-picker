// 天氣：日期範圍、推薦規則與排序（只負責判斷，不處理畫面）
const FORECAST_DAYS = 7 // 可以選今天起 7 天內的日期
const RAIN_LOW = 30 // 降雨機率低於 30%：適合戶外
const RAIN_HIGH = 60 // 降雨機率 60% 以上：不建議戶外
const LEVEL_ORDER = { good: 0, rainy: 0, ok: 1, umbrella: 1, bad: 2 } // 數字小的排前面

// 幾天後的日期，格式和日期欄位、天氣資料相同，例如 2026-12-23；一律用台灣時間
function getDateText(daysLater) {
	const date = new Date(Date.now() + daysLater * 24 * 60 * 60 * 1000)
	return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) // 瑞典的日期格式剛好是 年-月-日
}

// 現在幾點，換成從 0 點開始的分鐘數，例如 14:05 → 845；一樣用台灣時間
function getNowMinutes() {
	return toMinutes(new Date().toLocaleTimeString('sv-SE', { timeZone: 'Asia/Taipei', timeStyle: 'short' }))
}

function getTownName(spot) {
	return `${spot.city}${spot.town}`
}

// 推薦規則：good 推薦、rainy 推薦室內避雨、ok 可前往、umbrella 可前往但要帶傘、bad 不建議
function getWeatherLevel(indoor, rain) {
	if (indoor) return rain < RAIN_LOW ? 'ok' : 'rainy'
	if (rain < RAIN_LOW) return 'good'
	return rain < RAIN_HIGH ? 'umbrella' : 'bad'
}

// 把選擇日期的天氣放進每個景點的 weather；沒有預報時是 null
// 有官方公告（例如暫停開放）或當天公休的景點只放天氣，不給推薦等級，免得推薦到沒開的地方
function setSpotsWeather(spots, forecast, date) {
	const day = forecast ? forecast.dates.indexOf(date) : -1
	spots.forEach((spot) => {
		const town = forecast?.towns[getTownName(spot)]
		const rain = town?.rain[day] ?? null
		const temp = town?.temp[day] ?? null
		spot.weather = rain === null || temp === null ? null : { rain, temp, level: spot.notice || isClosedToday(spot) ? null : getWeatherLevel(spot.indoor, rain) }
	})
}

// 推薦的排前面，接著是不建議的，當天公休的排最後；同一級維持原本順序（精選在前），沒有等級的放中間
function sortByWeather(spots) {
	const getOrder = (spot) => (isClosedToday(spot) ? 3 : (LEVEL_ORDER[spot.weather?.level] ?? 1))
	return [...spots].sort((a, b) => getOrder(a) - getOrder(b))
}

// 天氣不建議前往；還沒讀到天氣時當作可以去
function isBadWeather(spot) {
	return spot.weather?.level === 'bad'
}
