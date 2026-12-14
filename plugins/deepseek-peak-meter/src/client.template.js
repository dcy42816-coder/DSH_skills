/**
 * DeepSeek API peak meter — Client half.
 *
 * Renders a one-line pill under the composer. The pill shows whether DeepSeek
 * API pricing is at peak or off-peak right now plus a live countdown; clicking
 * it opens the whale-girl card with the daily timeline and the current rates.
 *
 * Pricing facts follow the official page (2026-11 snapshot): peak hours are
 * 01:00–04:00 and 06:00–10:00 UTC on working days (Monday–Friday, excluding
 * Chinese public holidays); everything else — weekends and holidays in full —
 * is off-peak at exactly half the peak rate.
 *
 * Artwork: the whale girl is the maid-atelier character from
 * Small-tailqwq/dsh-deep-whale (MIT code / CC BY-NC-SA 4.0 artwork; character
 * design by 上善, DeepSeek-element maid redesign by zipzip). The three images
 * are embedded as data URIs by dev-tools/build-client.mjs, so see
 * NOTICE-ARTWORK.md for the full attribution chain before redistributing.
 *
 * This file is generated from src/client.template.js — edit that, not this.
 */
window.__ModuleLoader__.load({
  id: '@xiaoyu/dsh-peak-meter',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'peakMeter';
    const HOUR = 3600000;
    const DAY = 24 * HOUR;
    const BJ_OFFSET = 8 * HOUR;

    // Artwork data URIs, injected by dev-tools/build-client.mjs.
    const ASSET_OFF = '__ASSET_OFF__';
    const ASSET_PEAK = '__ASSET_PEAK__';
    const ASSET_FACE = '__ASSET_FACE__';

    /** Peak windows in UTC as [startHour, endHour). */
    const PEAK_WINDOWS_UTC = [[1, 4], [6, 10]];

    /**
     * Chinese public holidays. Source: 国务院办公厅关于2026年部分节假日安排的通知
     * (国办发明电〔2025〕7号). Weekend days are redundant here because weekends are
     * off-peak anyway; the list only needs the weekday holidays. Update the ranges
     * when the next year's notice is published.
     */
    const HOLIDAY_RANGES = [
      ['2026-01-01', '2026-01-03'],
      ['2026-02-15', '2026-02-23'],
      ['2026-04-04', '2026-04-06'],
      ['2026-05-01', '2026-05-05'],
      ['2026-06-19', '2026-06-21'],
      ['2026-09-25', '2026-09-27'],
      ['2026-10-01', '2026-10-07'],
    ];

    /** Per-million-token rates in USD: [cache hit, cache miss input, output]. */
    const PRICING = [
      { name: 'deepseek-flash', peak: [0.006, 0.3, 1.2], off: [0.003, 0.15, 0.6] },
      { name: 'deepseek-v4-pro', peak: [0.044, 1.32, 3.96], off: [0.022, 0.66, 1.98] },
    ];

    const PRICING_URL_ZH = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing';
    const PRICING_URL_EN = 'https://api-docs.deepseek.com/quick_start/pricing';

    const CSS = `
.dpm-bob { animation: dpm-bob 6.4s ease-in-out infinite; will-change: transform; }
@keyframes dpm-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) { .dpm-bob { animation: none !important; } }
`;

    /* ------------------------------------------------------------------ *
     * 1. Calendar arithmetic (all in UTC, presented in Beijing time UTC+8)
     * ------------------------------------------------------------------ */

    function pad2(n) {
      return n < 10 ? '0' + n : '' + n;
    }

    function utcDateKey(ms) {
      const d = new Date(ms);
      return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
    }

    function utcMidnight(ms) {
      const d = new Date(ms);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }

    const HOLIDAYS = (function () {
      const set = new Set();
      for (let i = 0; i < HOLIDAY_RANGES.length; i++) {
        const range = HOLIDAY_RANGES[i];
        const from = Date.parse(range[0] + 'T00:00:00Z');
        const to = Date.parse(range[1] + 'T00:00:00Z');
        for (let t = from; t <= to; t += DAY) set.add(utcDateKey(t));
      }
      return set;
    })();

    /**
     * Peak intervals for one Beijing calendar day. Their UTC date equals the
     * Beijing date (09:00–18:00 Beijing is 01:00–10:00 UTC on the same date),
     * so the weekday and holiday key of the supplied day start apply to the
     * windows as well.
     */
    function peakIntervalsForDay(dayStart) {
      const dow = new Date(dayStart).getUTCDay();
      if (dow === 0 || dow === 6) return [];
      if (HOLIDAYS.has(utcDateKey(dayStart))) return [];
      return PEAK_WINDOWS_UTC.map(function (w) {
        return [dayStart + w[0] * HOUR, dayStart + w[1] * HOUR];
      });
    }

    /** Current pricing period, its end, and the Beijing calendar facts. */
    function computePeriod(now) {
      const intervals = [];
      const base = utcMidnight(now);
      for (let i = -1; i <= 10; i++) intervals.push.apply(intervals, peakIntervalsForDay(base + i * DAY));

      let current = null;
      let nextStart = null;
      for (let i = 0; i < intervals.length; i++) {
        const iv = intervals[i];
        if (current === null && now >= iv[0] && now < iv[1]) current = iv;
        if (nextStart === null && iv[0] > now) nextStart = iv[0];
      }

      const bj = new Date(now + BJ_OFFSET);
      const bjDow = bj.getUTCDay();
      const bjKey = utcDateKey(now + BJ_OFFSET);
      const holiday = HOLIDAYS.has(bjKey);
      const working = bjDow !== 0 && bjDow !== 6 && !holiday;

      return {
        phase: current === null ? 'off' : 'peak',
        endsAt: current === null ? null : current[1],
        nextStart: nextStart,
        until: current === null ? nextStart : current[1],
        bjDow: bjDow,
        holiday: holiday,
        working: working,
        bjMinutes: bj.getUTCHours() * 60 + bj.getUTCMinutes() + bj.getUTCSeconds() / 60,
      };
    }

    function span(ms, t, compact) {
      const total = Math.max(0, Math.floor(ms / 1000));
      const day = Math.floor(total / 86400);
      const hour = Math.floor((total % 86400) / 3600);
      const minute = Math.floor((total % 3600) / 60);
      const second = total % 60;
      const parts = [];
      if (day > 0) parts.push(t('time.day', { n: day }));
      if (hour > 0 || day > 0) parts.push(t('time.hour', { n: hour }));
      if (compact) {
        if (day === 0 && hour === 0) parts.push(t('time.minute', { n: Math.max(1, minute) }));
        else if (day === 0 && minute > 0) parts.push(t('time.minute', { n: minute }));
      } else if (day > 0 || hour > 0 || minute > 0) {
        parts.push(t('time.minute', { n: minute }));
      } else {
        parts.push(t('time.second', { n: second }));
      }
      return parts.join(' ');
    }

    function momentLabel(ms, now, t) {
      const d = new Date(ms + BJ_OFFSET);
      const clock = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
      const key = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
      const todayKey = utcDateKey(now + BJ_OFFSET);
      if (key === todayKey) return clock;
      if (key === utcDateKey(now + BJ_OFFSET + DAY)) return t('time.tomorrow') + ' ' + clock;
      return t('weekday.' + d.getUTCDay()) + ' ' + clock;
    }

    /* ------------------------------------------------------------------ *
     * 2. Artwork (embedded by the build step) and its backdrop
     * ------------------------------------------------------------------ */

    /** Day / night backdrop drawn behind the character. */
    function Scene(props) {
      const svgProps = {
        viewBox: '0 0 116 186',
        preserveAspectRatio: 'xMidYMid slice',
        'aria-hidden': true,
        style: { display: 'block', width: '100%', height: '100%' },
      };
      if (props.mood === 'peak') {
        return h('svg', svgProps,
          h('circle', { key: 'glow', cx: 88, cy: 32, r: 40, fill: '#FFE7B5', opacity: 0.55 }),
          h('circle', { key: 'sun', cx: 88, cy: 32, r: 17, fill: '#FFD57E' }),
          h('path', {
            key: 'cloudA',
            d: 'M6 54 C 12 44 30 44 35 54 C 44 52 50 60 44 65 L 12 65 C 5 65 1 58 6 54 Z',
            fill: '#FFFFFF',
            opacity: 0.85,
          }),
          h('path', {
            key: 'cloudB',
            d: 'M64 84 C 69 76 83 76 87 84 C 94 83 99 89 94 93 L 68 93 C 62 93 59 88 64 84 Z',
            fill: '#FFFFFF',
            opacity: 0.5,
          }),
          h('path', {
            key: 'sea',
            d: 'M0 166 C 20 158 38 172 58 166 C 78 160 98 172 116 166 L 116 186 L 0 186 Z',
            fill: '#A7CDF5',
            opacity: 0.55,
          })
        );
      }
      const stars = [[24, 18, 1.5], [104, 22, 1.2], [84, 44, 1], [110, 58, 1.3], [18, 44, 1], [66, 14, 1.1], [98, 90, 0.9], [34, 104, 0.8]];
      return h('svg', svgProps,
        stars.map(function (s, i) {
          return h('circle', { key: 'star' + i, cx: s[0], cy: s[1], r: s[2], fill: '#DFF3FF', opacity: 0.85 });
        }),
        h('path', {
          key: 'moon',
          d: 'M40 18 A 14 14 0 1 0 40 46 A 11 11 0 1 1 40 18 Z',
          fill: '#F2E5B2',
          opacity: 0.95,
        }),
        h('path', {
          key: 'sea',
          d: 'M0 166 C 20 158 38 172 58 166 C 78 160 98 172 116 166 L 116 186 L 0 186 Z',
          fill: '#2B3C78',
          opacity: 0.7,
        })
      );
    }

    /** Small circular chibi head used on the badge. */
    function Avatar(props) {
      const isPeak = props.mood === 'peak';
      return h('span', {
        style: {
          width: 24,
          height: 24,
          flex: 'none',
          display: 'block',
          borderRadius: '50%',
          overflow: 'hidden',
          background: isPeak
            ? 'linear-gradient(180deg, #FFE7B5, #FFD57E)'
            : 'linear-gradient(180deg, #1B2550, #33427F)',
        },
      },
        h('img', {
          src: ASSET_FACE,
          alt: '',
          draggable: false,
          style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' },
        })
      );
    }

    /** The card portrait: sky backdrop plus the whale girl for this mood. */
    function Portrait(props) {
      const isPeak = props.mood === 'peak';
      return h('div', {
        style: {
          position: 'relative',
          width: 132,
          height: 190,
          flex: 'none',
          borderRadius: 12,
          overflow: 'hidden',
          background: isPeak
            ? 'linear-gradient(180deg, #EAF6FF 0%, #C6E2FF 62%, #A7CDF5 100%)'
            : 'linear-gradient(180deg, #080F24 0%, #16224D 58%, #2B3C78 100%)',
        },
      },
        h('div', { style: { position: 'absolute', inset: 0 } }, h(Scene, { mood: props.mood })),
        h('img', {
          src: isPeak ? ASSET_PEAK : ASSET_OFF,
          alt: '',
          draggable: false,
          className: 'dpm-bob',
          style: {
            position: 'absolute',
            inset: 0,
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'center bottom',
            pointerEvents: 'none',
            filter: 'drop-shadow(0 8px 14px rgba(8, 15, 36, 0.28))',
          },
        })
      );
    }

    /* ------------------------------------------------------------------ *
     * 3. Components
     * ------------------------------------------------------------------ */

    function useNow() {
      const state = React.useState(function () {
        return Date.now();
      });
      const now = state[0];
      const setNow = state[1];
      React.useEffect(function () {
        const id = window.setInterval(function () {
          setNow(Date.now());
        }, 1000);
        return function () {
          window.clearInterval(id);
        };
      }, []);
      return now;
    }

    function pill(text, color, neutral) {
      return h('span', {
        style: {
          fontSize: 10.5,
          lineHeight: '15px',
          padding: '0 7px',
          borderRadius: 999,
          border: '1px solid ' + color,
          color: neutral ? 'var(--dsw-alias-label-secondary)' : color,
          fontWeight: 600,
          whiteSpace: 'nowrap',
        },
      }, text);
    }

    function money(n) {
      return '$' + (n < 0.1 ? n.toFixed(3) : n.toFixed(2));
    }

    function Prices(props) {
      const t = props.t;
      const isPeak = props.isPeak;
      const rows = PRICING.map(function (m) {
        const v = isPeak ? m.peak : m.off;
        return h('div', {
          key: m.name,
          style: { display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11, lineHeight: '15px' },
        },
          h('span', { style: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, m.name),
          h('span', {
            style: { color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
          }, t('prices.row', { hit: money(v[0]), miss: money(v[1]), out: money(v[2]) }))
        );
      });
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
        h('div', { style: { fontSize: 10.5, lineHeight: '14px', color: 'var(--dsw-alias-label-caption)' } }, t('prices.title')),
        rows
      );
    }

    function Timeline(props) {
      const st = props.state;
      const t = props.t;
      const marker = st.bjMinutes / 1440;
      const bands = st.working ? [[9, 12], [14, 18]] : [];
      const ticks = ['00:00', '06:00', '12:00', '18:00', '24:00'];
      const hint = st.holiday ? t('timeline.holiday') : !st.working ? t('timeline.weekend') : t('timeline.working');
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3 } },
        h('div', {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            fontSize: 10.5,
            lineHeight: '14px',
            color: 'var(--dsw-alias-label-caption)',
          },
        },
          h('span', { style: { whiteSpace: 'nowrap' } }, t('timeline.title', { day: t('weekday.' + st.bjDow) })),
          h('span', { style: { textAlign: 'right' } }, hint)
        ),
        h('div', {
          style: {
            position: 'relative',
            height: 9,
            borderRadius: 5,
            background: 'var(--dsw-alias-bg-layer-2)',
            border: '1px solid var(--dsw-alias-border-l1)',
            overflow: 'hidden',
          },
        },
          bands.map(function (b, i) {
            return h('span', {
              key: 'band' + i,
              style: {
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: (b[0] / 24) * 100 + '%',
                width: ((b[1] - b[0]) / 24) * 100 + '%',
                background: 'var(--dsw-alias-state-warn-primary)',
                opacity: 0.55,
              },
            });
          }),
          h('span', {
            key: 'marker',
            style: {
              position: 'absolute',
              top: -1,
              bottom: -1,
              left: 'calc(' + marker * 100 + '% - 1px)',
              width: 2,
              borderRadius: 1,
              background: 'var(--dsw-alias-label-primary)',
            },
          })
        ),
        h('div', {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 9.5,
            lineHeight: '12px',
            color: 'var(--dsw-alias-label-caption)',
            fontVariantNumeric: 'tabular-nums',
          },
        },
          ticks.map(function (tick) {
            return h('span', { key: tick }, tick);
          })
        )
      );
    }

    function Entry(props) {
      const t = props.t;
      const now = useNow();
      const state = React.useState(false);
      const open = state[0];
      const setOpen = state[1];
      const st = computePeriod(now);
      const isPeak = st.phase === 'peak';
      const mood = isPeak ? 'peak' : 'valley';
      const accent = isPeak ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-state-success-primary)';
      const statusText = isPeak ? t('badge.peak') : t('badge.off');
      const untilText = st.until === null ? '' : span(st.until - now, t, true);
      const countText = st.until === null ? '' : t(isPeak ? 'badge.toOff' : 'badge.toPeak') + ' ' + untilText;
      const untilLong = st.until === null ? '' : span(st.until - now, t, false);
      const target = st.until === null ? '' : momentLabel(st.until, now, t);
      const pricingUrl = t('link.pricingUrl');

      const badge = h('button', {
        type: 'button',
        onClick: function () {
          setOpen(function (v) {
            return !v;
          });
        },
        'aria-expanded': open,
        'aria-label': open ? t('badge.collapse') : t('badge.expand'),
        title: isPeak ? t('card.untilOff', { span: untilLong }) : t('card.untilPeak', { span: untilLong }),
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '3px 10px 3px 4px',
          borderRadius: 999,
          border: '1px solid var(--dsw-alias-border-l1)',
          background: 'var(--dsw-alias-bg-layer-1)',
          color: 'var(--dsw-alias-label-secondary)',
          font: 'inherit',
          fontSize: 12,
          lineHeight: '18px',
          cursor: 'pointer',
        },
      },
        h(Avatar, { mood: mood }),
        h('span', { style: { fontWeight: 700, color: 'var(--dsw-alias-label-primary)', whiteSpace: 'nowrap' } }, statusText),
        h('span', { style: { width: 4, height: 4, borderRadius: 2, background: accent, flex: 'none' } }),
        h('span', { style: { whiteSpace: 'nowrap' } }, countText),
        h('svg', {
          width: 10,
          height: 10,
          viewBox: '0 0 12 12',
          'aria-hidden': true,
          style: { flex: 'none', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease' },
        }, h('path', {
          d: 'M3 4.5 L6 7.5 L9 4.5',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
      );

      const info = h('div', {
        style: {
          flex: '1 1 auto',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          padding: '2px 0',
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 13, fontWeight: 700, color: 'var(--dsw-alias-label-primary)' } }, t('card.title')),
          pill(statusText, accent, false),
          pill(isPeak ? t('card.pricePeak') : t('card.priceOff'), 'var(--dsw-alias-border-l2)', true)
        ),
        h('div', { style: { fontSize: 11.5, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)' } },
          isPeak ? t('caption.peak') : t('caption.off')),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } },
            isPeak ? t('card.untilOff', { span: untilLong }) : t('card.untilPeak', { span: untilLong })),
          target === '' ? null : h('span', { style: { fontSize: 10.5, color: 'var(--dsw-alias-label-caption)' } },
            t('card.next', { when: target }))
        ),
        h(Timeline, { state: st, t: t }),
        h('div', { style: { fontSize: 11, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)' } }, t('rule')),
        h(Prices, { t: t, isPeak: isPeak }),
        h('div', {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            alignItems: 'center',
            fontSize: 10.5,
            lineHeight: '14px',
            color: 'var(--dsw-alias-label-caption)',
          },
        },
          h('span', null, t('prices.snapshot')),
          h('a', {
            href: pricingUrl,
            target: '_blank',
            rel: 'noreferrer noopener',
            style: { color: 'var(--dsw-alias-link)', textDecoration: 'none', whiteSpace: 'nowrap' },
          }, t('link.pricing') + ' ↗')
        ),
        h('div', { style: { fontSize: 9.5, lineHeight: '13px', color: 'var(--dsw-alias-label-caption)' } }, t('credit'))
      );

      const card = open
        ? h('div', {
            style: {
              marginTop: 8,
              width: '100%',
              maxWidth: 540,
              padding: 12,
              display: 'flex',
              gap: 14,
              alignItems: 'stretch',
              textAlign: 'left',
              borderRadius: 14,
              border: '1px solid var(--dsw-alias-border-l1)',
              background: 'var(--dsw-alias-bg-layer-1)',
              boxShadow: '0 10px 28px rgba(10, 20, 50, 0.12)',
            },
          }, h(Portrait, { mood: mood }), info)
        : null;

      return h('div', {
        style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, width: '100%', paddingTop: 2 },
      },
        h('style', { key: 'dpm-css' }, CSS),
        badge,
        card
      );
    }

    /* ------------------------------------------------------------------ *
     * 4. Locale dictionaries
     * ------------------------------------------------------------------ */

    const zh = {
      'slot.label': 'DeepSeek 峰谷',
      'badge.peak': '峰时 · 原价',
      'badge.off': '谷时 · 5 折',
      'badge.toPeak': '距峰时',
      'badge.toOff': '距谷时',
      'badge.expand': '展开 DeepSeek 峰谷面板',
      'badge.collapse': '收起 DeepSeek 峰谷面板',
      'card.title': 'DeepSeek API 峰谷',
      'card.pricePeak': '原价',
      'card.priceOff': '5 折',
      'card.untilPeak': '距峰时还有 {span}',
      'card.untilOff': '距谷时还有 {span}',
      'card.next': '下次切换：{when}',
      'caption.peak': '鲸鱼娘抱着账本加班——现在是峰时原价',
      'caption.off': '鲸鱼娘在打盹——现在调用便宜一半',
      'timeline.title': '今天 {day}（北京时间）',
      'timeline.working': '工作日：09:00–12:00、14:00–18:00 峰时',
      'timeline.weekend': '周末：全天谷时',
      'timeline.holiday': '法定节假日：全天谷时',
      'rule': '峰时：工作日 09:00–12:00、14:00–18:00（北京时间）。其余时间——含周末和法定节假日全天——按谷时计价，费率正好是峰时的一半。',
      'prices.title': '当前费率（美元 / 百万 token）',
      'prices.row': '命中 {hit} · 输入 {miss} · 输出 {out}',
      'prices.snapshot': '价格快照 2026-11 · 以官方定价页为准',
      'credit': '立绘：上善 / zipzip / Small-tailqwq · CC BY-NC-SA 4.0',
      'link.pricing': '官方定价页',
      'link.pricingUrl': PRICING_URL_ZH,
      'time.day': '{n} 天',
      'time.hour': '{n} 小时',
      'time.minute': '{n} 分',
      'time.second': '{n} 秒',
      'time.tomorrow': '明天',
      'weekday.0': '周日',
      'weekday.1': '周一',
      'weekday.2': '周二',
      'weekday.3': '周三',
      'weekday.4': '周四',
      'weekday.5': '周五',
      'weekday.6': '周六',
    };

    const en = {
      'slot.label': 'DeepSeek peak meter',
      'badge.peak': 'Peak · list price',
      'badge.off': 'Off-peak · 50% off',
      'badge.toPeak': 'to peak',
      'badge.toOff': 'to off-peak',
      'badge.expand': 'Open the DeepSeek peak meter',
      'badge.collapse': 'Close the DeepSeek peak meter',
      'card.title': 'DeepSeek API peak meter',
      'card.pricePeak': 'list price',
      'card.priceOff': '50% off',
      'card.untilPeak': 'Peak starts in {span}',
      'card.untilOff': 'Off-peak starts in {span}',
      'card.next': 'Next switch: {when}',
      'caption.peak': 'She is on the ledger shift — peak rates apply',
      'caption.off': 'She is dozing — calls cost half right now',
      'timeline.title': 'Today ({day}, UTC+8)',
      'timeline.working': 'Workday: peak 09:00–12:00 and 14:00–18:00',
      'timeline.weekend': 'Weekend: off-peak all day',
      'timeline.holiday': 'Holiday: off-peak all day',
      'rule': 'Peak: workdays 09:00–12:00 and 14:00–18:00 (UTC+8). Everything else — including all of weekends and Chinese public holidays — bills at off-peak rates, exactly half of peak.',
      'prices.title': 'Current rates (USD / 1M tokens)',
      'prices.row': 'hit {hit} · in {miss} · out {out}',
      'prices.snapshot': 'Price snapshot 2026-11 · see the official page',
      'credit': 'Artwork: 上善 / zipzip / Small-tailqwq · CC BY-NC-SA 4.0',
      'link.pricing': 'Official pricing',
      'link.pricingUrl': PRICING_URL_EN,
      'time.day': '{n}d',
      'time.hour': '{n}h',
      'time.minute': '{n}m',
      'time.second': '{n}s',
      'time.tomorrow': 'tomorrow',
      'weekday.0': 'Sun',
      'weekday.1': 'Mon',
      'weekday.2': 'Tue',
      'weekday.3': 'Wed',
      'weekday.4': 'Thu',
      'weekday.5': 'Fri',
      'weekday.6': 'Sat',
    };

    /* ------------------------------------------------------------------ *
     * 5. Plugin body
     * ------------------------------------------------------------------ */

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en });
      }, 'peak-meter: dictionaries');

      const t = ctx.locale.bind(NS);
      ctx.slots.inject('conversation.composer.dock', function () {
        return ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'deepseek-peak-meter',
          order: 2,
          label: function () {
            return t('slot.label');
          },
        }, function PeakMeterEntry() {
          return h(Entry, { t: t });
        });
      });
    }

    return {
      inject: ['slots', 'locale'],
      apply: apply,
    };
  },
});
