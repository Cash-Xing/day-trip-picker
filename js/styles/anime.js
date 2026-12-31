// 動漫怪獸：抽籤時，怪獸的特寫橫過畫面，景點名稱在旁邊輪流出現；停下來時噴出光束、大吼一聲，再寫進首屏的對話框
const SHOUT_TIME = 1000 // 光束和「吼！就去這裡！」停多久（毫秒）
// 用過動漫怪獸的話，首屏已經從 <template> 搬到 heroes 裡（style-switch.js）
const animeHero = heroes.anime ?? document.querySelector('#hero-anime').content
const cutinEl = animeHero.querySelector('.cutin')
const cutinNameEl = animeHero.querySelector('.cutin-name')
const bubbleEl = animeHero.querySelector('.lead')

styleEffects.anime = {
	drawing(name) {
		cutinEl.hidden = false
		cutinNameEl.textContent = name
	},
	async decided() {
		if (cutinEl.hidden) return // 使用者設定「減少動態效果」時沒有特寫，不用等
		cutinEl.classList.add('is-decided')
		await new Promise((resolve) => {
			setTimeout(resolve, SHOUT_TIME)
		})
		cutinEl.classList.remove('is-decided')
	},
	// 特寫在這裡收起來，不寫在 decided：播到一半換成別的風格，再換回來時，也會執行到這裡
	drawn(spot) {
		cutinEl.hidden = true
		bubbleEl.replaceChildren('吼！就去這裡！', createEl('br'), `${spot.name}！`)
	},
}
