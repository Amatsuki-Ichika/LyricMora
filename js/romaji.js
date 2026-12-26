/* =========================================================
   LyricMora · Japanese Kana Romaji
   Rules:
   - Kana use Hepburn romanization (including digraphs, sokuon and long vowels)
   - Words containing kanji have ambiguous readings and are hidden by default
   - Explicit readings such as "漢字(かんじ)" / "漢字（かんじ）" are supported
   ========================================================= */
(function () {
  "use strict";

  var KANJI_RE = /[㐀-䶿一-鿿豈-﫿]/;
  var KANA_RE = /[ぁ-ゖァ-ヺ]/;

  var MAP = {
    "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
    "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko",
    "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho",
    "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu", "よ": "yo",
    "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro",
    "わ": "wa", "ゐ": "wi", "ゑ": "we", "を": "o", "ん": "n",
    "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
    "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
    "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
    "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
    "ゔ": "vu",
    "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ゎ": "wa"
  };

  var COMBOS = {
    "きゃ": "kya", "きゅ": "kyu", "きょ": "kyo",
    "しゃ": "sha", "しゅ": "shu", "しょ": "sho",
    "ちゃ": "cha", "ちゅ": "chu", "ちょ": "cho",
    "にゃ": "nya", "にゅ": "nyu", "にょ": "nyo",
    "ひゃ": "hya", "ひゅ": "hyu", "ひょ": "hyo",
    "みゃ": "mya", "みゅ": "myu", "みょ": "myo",
    "りゃ": "rya", "りゅ": "ryu", "りょ": "ryo",
    "ぎゃ": "gya", "ぎゅ": "gyu", "ぎょ": "gyo",
    "じゃ": "ja", "じゅ": "ju", "じょ": "jo",
    "ぢゃ": "ja", "ぢゅ": "ju", "ぢょ": "jo",
    "びゃ": "bya", "びゅ": "byu", "びょ": "byo",
    "ぴゃ": "pya", "ぴゅ": "pyu", "ぴょ": "pyo",
    "ふぁ": "fa", "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo",
    "てぃ": "ti", "でぃ": "di",
    "うぃ": "wi", "うぇ": "we", "うぉ": "wo",
    "じぇ": "je", "ちぇ": "che", "しぇ": "she",
    "ゔぁ": "va", "ゔぃ": "vi", "ゔぇ": "ve", "ゔぉ": "vo"
  };

  function toHiragana(str) {
    var out = "";
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code >= 0x30a1 && code <= 0x30f6) out += String.fromCharCode(code - 0x60);
      else out += str[i];
    }
    return out;
  }

  function romanizeKana(input) {
    var s = toHiragana(String(input || ""));
    var out = "";
    var pendingTsu = false;

    for (var i = 0; i < s.length; i++) {
      var ch = s[i];

      if (ch === "っ") { pendingTsu = true; continue; }

      if (ch === "ー") {
        var vowels = out.match(/[aeiou]/g);
        if (vowels && vowels.length) out += vowels[vowels.length - 1];
        continue;
      }

      var next = s[i + 1] || "";
      var combo = COMBOS[ch + next];
      var romaji;
      if (combo) { romaji = combo; i++; }
      else romaji = MAP[ch] || (KANA_RE.test(ch) ? "" : ch);

      if (!romaji) continue;

      if (pendingTsu) {
        if (romaji.indexOf("ch") === 0) romaji = "t" + romaji;
        else if (romaji.indexOf("sh") === 0) romaji = "s" + romaji;
        else if (romaji.indexOf("ts") === 0) romaji = "t" + romaji;
        else romaji = romaji.charAt(0) + romaji;
        pendingTsu = false;
      }
      out += romaji;
    }
    return out;
  }

  function hasKanji(text) {
    return KANJI_RE.test(String(text || ""));
  }

  function toRomaji(text) {
    var t = String(text == null ? "" : text).trim();
    if (!t) return "";

    // Explicit reading: 漢字(かんじ)
    var reading = t.match(/^(.+?)[（(]([ぁ-んァ-ヶー]+)[)）]$/);
    if (reading) return romanizeKana(reading[2]);

    // Kanji words have ambiguous readings and are hidden by default
    if (hasKanji(t)) return "";

    return romanizeKana(t);
  }

  window.JapaneseRomaji = {
    toRomaji: toRomaji,
    hasKanji: hasKanji,
    romanizeKana: romanizeKana
  };
})();
