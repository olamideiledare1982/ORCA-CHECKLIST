/* Digital Nav Log, built into the app. Runs in its own shadow root so its styles never touch the app. */
(function () {
'use strict';
var CSS = ":host{\n  color-scheme:dark;\n  --bg:#0b1118; --panel:#121b26; --panel2:#182534; --line:#233245; --text:#e7eef6; --muted:#8fa3b8;\n  --accent:#4cc3ff; --accent-bg:rgba(76,195,255,.12); --good:#3ddc97; --warn:#ffb454; --bad:#ff6b6b; --pass:#5d7189;\n  --mono:ui-monospace,\"SF Mono\",Menlo,Consolas,\"Liberation Mono\",monospace;\n  --sans:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Helvetica,Arial,sans-serif;\n}\n:host([data-theme=\"light\"]){\n  color-scheme:light;\n  --bg:#eef2f7; --panel:#ffffff; --panel2:#f4f7fb; --line:#d5dde8; --text:#0f1b2a; --muted:#5a6b80;\n  --accent:#0a74c9; --accent-bg:rgba(10,116,201,.10); --good:#13875a; --warn:#b36b00; --bad:#c62d2d; --pass:#8a98a9;\n}\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n:host{display:block;margin:0;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:15px;line-height:1.35;-webkit-user-select:text;user-select:text}\ninput,textarea,select{-webkit-user-select:text;user-select:text}\n.nl{padding-bottom:env(safe-area-inset-bottom)}\nbutton,input,select,textarea{font:inherit;color:inherit}\nbutton{cursor:pointer}\n.mono{font-family:var(--mono)}\n.hide{display:none!important}\n\n/* top bar */\n#top{position:sticky;top:0;z-index:30;background:var(--panel);border-bottom:1px solid var(--line);padding:0 12px 0}\n.bar{display:flex;align-items:center;gap:10px;min-height:52px;flex-wrap:wrap;padding:6px 0}\n.brand{font-weight:700;letter-spacing:.04em;font-size:13px;color:var(--accent);text-transform:uppercase}\n.flt{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;flex:1;min-width:200px}\n.flt b{font-size:19px;font-family:var(--mono)}\n.flt .rt{font-family:var(--mono);font-size:16px}\n.flt .sub{color:var(--muted);font-size:13px}\n.zulu{font-family:var(--mono);font-size:20px;font-weight:700;color:var(--accent);min-width:78px;text-align:right}\n.btn{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:8px 12px;min-height:40px;font-size:14px}\n.btn:active{filter:brightness(1.2)}\n.btn.primary{background:var(--accent);border-color:var(--accent);color:#04121c;font-weight:700}\n.btn.small{min-height:32px;padding:4px 10px;font-size:13px;border-radius:8px}\n.chk-pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;border-radius:999px;padding:3px 10px;border:1px solid var(--line);background:var(--panel2);cursor:pointer}\n.chk-pill.ok{color:var(--good);border-color:color-mix(in srgb,var(--good) 50%,transparent)}\n.chk-pill.bad{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 60%,transparent)}\nnav.tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;margin:0 -12px;padding:0 8px}\nnav.tabs::-webkit-scrollbar{display:none}\nnav.tabs button{background:none;border:0;border-bottom:3px solid transparent;padding:10px 14px;color:var(--muted);font-weight:600;white-space:nowrap;font-size:14px}\nnav.tabs button.on{color:var(--text);border-bottom-color:var(--accent)}\n\nmain{padding:12px;max-width:1500px;margin:0 auto}\n\n/* empty state */\n#empty{max-width:640px;margin:8vh auto;text-align:center;padding:0 16px}\n#empty h1{font-size:26px;margin:0 0 6px}\n#empty p{color:var(--muted);margin:6px 0}\n.drop{border:2px dashed var(--line);border-radius:18px;padding:34px 18px;margin:20px 0;background:var(--panel);transition:.15s}\n.drop.over{border-color:var(--accent);background:var(--accent-bg)}\n.drop .ic{font-size:40px}\n.recent{text-align:left;margin-top:18px}\n.recent h3{font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px}\n.recent button{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:6px}\n.recent .t{font-family:var(--mono)}\n.recent .d{color:var(--muted);font-size:12px}\n#busy{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:100}\n#busy div{background:var(--panel);border:1px solid var(--line);padding:20px 26px;border-radius:14px;font-weight:600}\n.err{background:color-mix(in srgb,var(--bad) 14%,var(--panel));border:1px solid var(--bad);border-radius:12px;padding:12px 14px;margin:12px 0;text-align:left}\n.warnbox{background:color-mix(in srgb,var(--warn) 14%,var(--panel));border:1px solid var(--warn);border-radius:12px;padding:10px 14px;margin:0 0 12px}\n\n/* summary strip */\n.sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}\n.sum>div{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:8px 12px;min-height:62px}\n.sum .k{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}\n.sum .v{font-family:var(--mono);font-size:21px;font-weight:700;margin-top:2px}\n.sum .s{font-size:12px;color:var(--muted);font-family:var(--mono)}\n.sum .next{grid-column:span 2;border-color:var(--accent);background:var(--accent-bg)}\n.early{color:var(--accent)} .late{color:var(--warn)} .good{color:var(--good)} .bad{color:var(--bad)}\n.ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px}\n.ctl label{font-size:13px;color:var(--muted);display:flex;align-items:center;gap:6px}\n.ctl input[type=text]{width:70px}\ninput[type=text],textarea,select{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-height:34px;width:100%;outline:none}\ninput[type=text]:focus,textarea:focus{border-color:var(--accent)}\ninput.t4{font-family:var(--mono);text-align:center;letter-spacing:.04em;padding:6px 2px}\n.tog{display:inline-flex;align-items:center;gap:6px;background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:13px;cursor:pointer;user-select:none}\n.tog.on{background:var(--accent-bg);border-color:var(--accent);color:var(--accent)}\n\n/* nav log grid */\n.navwrap{background:var(--panel);border:1px solid var(--line);border-radius:14px}\n.wp,.hdr{display:grid;align-items:center;column-gap:6px;padding:6px 10px;\n  grid-template-columns:46px 54px minmax(150px,1.3fr) 66px 58px 70px 70px 52px 56px 64px 78px 84px;\n  grid-template-areas:\"chk awy name dist et eta ata fl mach gs fuel act\"}\n.hdr{position:sticky;top:var(--hdrh,96px);z-index:5;background:var(--panel2);font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--line);padding-top:8px;padding-bottom:8px;border-radius:13px 13px 0 0}\n.hdr>div{line-height:1.15}\n.hdr small{display:block;text-transform:none;letter-spacing:0;opacity:.8}\n.c-chk{grid-area:chk}.c-awy{grid-area:awy}.c-name{grid-area:name}.c-crs{grid-area:crs}.c-dist{grid-area:dist}.c-et{grid-area:et}\n.c-eta{grid-area:eta}.c-ata{grid-area:ata}.c-fl{grid-area:fl}.c-mach{grid-area:mach}.c-gs{grid-area:gs}.c-wind{grid-area:wind}\n.c-fuel{grid-area:fuel}.c-act{grid-area:act}\n.wp{border-bottom:1px solid var(--line);min-height:58px;position:relative}\n.wp:last-child{border-bottom:0}\n.wp .big{font-family:var(--mono);font-size:15px;font-weight:600}\n.wp .sm{font-family:var(--mono);font-size:11.5px;color:var(--muted)}\n.wp .lab{display:none}\n.nm{font-family:var(--mono);font-size:17px;font-weight:700;letter-spacing:.02em}\n.nm .ex{font-size:12px;color:var(--muted);font-weight:500;margin-left:6px}\n.desc{font-size:12px;color:var(--muted)}\n.awy{font-family:var(--mono);font-size:12.5px;color:var(--accent);font-weight:600}\n.pos{font-family:var(--mono);font-size:11px;color:var(--muted);letter-spacing:.01em}\n.wp.pseudo{background:var(--panel2);min-height:44px}\n.susp{font-size:11.5px;line-height:1.3;color:var(--warn);margin-top:3px}\n.wp:has(.susp){box-shadow:inset 3px 0 0 var(--warn)}\n.wp.pseudo .nm{font-size:14px;color:var(--muted)}\n.wp.passed{opacity:.5}\n.wp.passed .nm{text-decoration:line-through;text-decoration-color:var(--pass)}\n.wp.next{background:var(--accent-bg);box-shadow:inset 4px 0 0 var(--accent)}\n.passbtn{width:38px;height:38px;border-radius:50%;border:2px solid var(--line);background:var(--panel2);display:flex;align-items:center;justify-content:center;font-size:18px;color:transparent;padding:0}\n.wp.next .passbtn{border-color:var(--accent)}\n.wp.passed .passbtn{background:var(--good);border-color:var(--good);color:#04180f}\n.phase{display:inline-block;font-family:var(--mono);font-size:11px;font-weight:700;padding:1px 6px;border-radius:5px;background:var(--panel2);border:1px solid var(--line);color:var(--muted)}\n.phase.clb{color:var(--good)} .phase.dsc{color:var(--warn)}\n.flchg{color:var(--warn)}\n.eta .big{color:var(--accent)}\n.delta{font-family:var(--mono);font-size:11.5px}\n.wp input.t4{width:100%}\n.actwrap{display:flex;flex-direction:column;gap:2px}\n.notebtn{position:absolute;right:4px;top:3px;background:none;border:0;color:var(--muted);font-size:13px;padding:2px 6px;opacity:.6}\n.notebtn.has{color:var(--warn);opacity:1}\n.noterow{grid-column:1/-1;padding:2px 0 4px 50px}\n.noterow input{font-size:14px}\n\n/* events */\n.ev{display:flex;gap:10px;align-items:center;padding:7px 12px;border-bottom:1px solid var(--line);font-size:13px;flex-wrap:wrap}\n.ev .ic{width:22px;text-align:center}\n.ev.fir{background:linear-gradient(90deg,rgba(155,120,255,.16),transparent 70%);color:var(--text)}\n.ev.fir b{font-family:var(--mono)}\n.ev.fir input{max-width:150px;margin-left:auto}\n.ev.etops{background:linear-gradient(90deg,rgba(61,220,151,.14),transparent 70%)}\n.ev.cp{background:linear-gradient(90deg,rgba(255,180,84,.16),transparent 70%)}\n.ev.check{background:var(--panel2)}\n.ev label{display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;min-height:30px}\n.ev input[type=checkbox],.cl input[type=checkbox]{width:22px;height:22px;accent-color:var(--good);flex:none}\n.ev .mono{font-size:12px}\n.ev .tag{font-size:10.5px;font-weight:700;letter-spacing:.06em;border-radius:5px;padding:2px 6px;border:1px solid currentColor;text-transform:uppercase}\n.c2{border-bottom:1px solid var(--line);background:linear-gradient(90deg,rgba(255,107,107,.13),transparent 60%);padding:8px 12px}\n.c2 h4{margin:0 0 6px;font-size:13px;letter-spacing:.05em;color:var(--bad)}\n.c2.exit h4{color:var(--warn)}\n.cl{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:2px 16px}\n.cl label{display:flex;align-items:center;gap:10px;min-height:34px;font-size:13px;cursor:pointer}\n.cl .hf{display:flex;gap:8px;align-items:center;grid-column:1/-1;font-size:13px}\n.cl .hf input{max-width:120px}\n.cl label.done span{text-decoration:line-through;color:var(--muted)}\n\n/* cards */\n.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:12px}\n.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px}\n.card.wide{grid-column:1/-1}\n.card h3{margin:0 0 8px;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}\ntable.kv{width:100%;border-collapse:collapse;font-size:14px}\ntable.kv td,table.kv th{padding:5px 4px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}\ntable.kv tr:last-child td{border-bottom:0}\ntable.kv td.r,table.kv th.r{text-align:right;font-family:var(--mono)}\ntable.kv th{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;font-weight:600}\ntable.kv td.k{color:var(--muted);width:42%}\n.big2{font-family:var(--mono);font-size:22px;font-weight:700}\n.chips{display:flex;flex-wrap:wrap;gap:6px}\n.chip{font-family:var(--mono);font-size:13px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:4px 8px}\n.chip b{color:var(--accent)}\npre.raw{white-space:pre-wrap;word-break:break-word;font-family:var(--mono);font-size:12.5px;margin:0;line-height:1.5}\n.route{font-family:var(--mono);font-size:14px;line-height:1.7;word-break:break-word;background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:10px 12px}\n.lines div{padding:3px 0;border-bottom:1px dashed var(--line);font-size:13.5px}\n.lines div:last-child{border-bottom:0}\n.flag{font-family:var(--mono);font-size:11px;border-radius:4px;padding:1px 5px;background:var(--panel2);border:1px solid var(--line);color:var(--warn)}\nsvg text{font-family:var(--mono)}\n.sec{margin:18px 0 8px;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}\n.cps{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:12px}\n.ok-row{color:var(--good)} .bad-row{color:var(--warn)}\n.fuelbig td.r{font-size:15px}\ntr.hl td{background:var(--accent-bg)}\n.meter{height:8px;border-radius:5px;background:var(--panel2);overflow:hidden;margin-top:3px}\n.meter i{display:block;height:100%;background:var(--good)}\n\n/* ---- narrower screens ---- */\n@media (max-width:1180px){\n  .wp,.hdr{grid-template-columns:46px 50px minmax(130px,1.2fr) 62px 54px 66px 68px 50px 62px 76px 80px;\n    grid-template-areas:\"chk awy name dist et eta ata fl gs fuel act\"}\n  .c-mach{display:none}\n}\n@media (max-width:860px){\n  .hdr{display:none}\n  .wp{grid-template-columns:46px repeat(5,minmax(0,1fr));row-gap:4px;padding:8px 10px;\n    grid-template-areas:\"chk name name name dist et\" \"chk awy fl gs fuel fuel\" \"chk eta ata ata act act\"}\n  .wp.pseudo{grid-template-areas:\"chk name name name dist et\" \"chk awy fl gs fuel fuel\" \"chk eta . . . .\"}\n  .wp.pseudo .c-ata,.wp.pseudo .c-act{display:none}\n  .wp .lab{display:block;font-size:9.5px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;font-family:var(--sans)}\n  .c-mach{display:none}\n  .noterow{padding-left:50px}\n  .cps{grid-template-columns:1fr}\n}\n@media (max-width:640px){\n  .wp{grid-template-columns:46px repeat(4,1fr);\n    grid-template-areas:\"chk name name name awy\" \"chk dist dist et eta\" \"chk fl gs fuel fuel\" \"chk ata ata act act\"}\n  .wp.pseudo{grid-template-areas:\"chk name name name awy\" \"chk dist dist et eta\" \"chk fl gs fuel fuel\"}\n  .c-awy{text-align:right}\n  .sum .next{grid-column:1/-1}\n}\n@media (max-width:520px){\n  .flt b{font-size:17px}\n  .zulu{font-size:17px}\n  .brand{display:none}\n}\n.brand,.flt b,.flt .rt{display:none}\n\n@media (max-width:520px){\n.sum .k,table.kv th,.pos,.flag,.phase{font-size:12px}\n.hdr,.ev .tag{font-size:11.5px}\n.wp .sm,.delta,.susp{font-size:12.5px}\n}\n.pre .rsv .rr{display:grid;grid-template-columns:1fr 96px 30px;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}\n.pre .rsv .rn small{display:block;color:var(--muted);font-size:12px}\n.pre .rsv input{width:100%;background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:8px;font-size:16px;text-align:right;font-family:var(--mono)}\n.pre .rsv input.ed{border-color:var(--warn);color:var(--warn)}\n.pre .rsv .undo{visibility:hidden;background:none;border:0;color:var(--warn);font-size:20px;padding:0}\n.pre .rsv .undo.show{visibility:visible}\n.pre .rsv .cl{display:flex;justify-content:space-between;gap:8px;padding:6px 0;color:var(--muted);font-size:13px}\n.pre .rsv .cl b{color:var(--text);font-family:var(--mono)}\n.pre .rsv .res{text-align:center;padding:12px 0 2px}\n.pre .rsv .res small{color:var(--muted)}\n.pre .rsv .big{font-family:var(--mono);font-size:44px;font-weight:700;color:var(--accent)}\n.pre .rsv .big.badc{color:var(--bad,#ff6b6b)}\n.pre .rsv .bad{color:var(--bad,#ff6b6b);font-size:13px}\n.pre .rsv .wn{color:var(--warn);font-size:13px;margin:4px 0 8px}\n.pre .pi input{width:100%;min-width:0;background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:6px 8px;font-size:19px;font-weight:600;font-family:var(--mono);text-align:right}\n.pre .pi input.ed{border-color:var(--warn);color:var(--warn)}\n.pre .pi .undo{visibility:hidden;background:none;border:0;color:var(--warn);font-size:20px;padding:0}\n.pre .pi .undo.show{visibility:visible}\n.pre .rn2{font-size:11px;color:var(--muted);font-weight:400;margin-top:2px}\ntr.used td{color:var(--accent);font-weight:600}\n.tg2{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.04em;color:#04141f;background:var(--accent);border-radius:4px;padding:1px 5px;margin-left:6px}";
CSS += "\n/* master flight log layout */\n.mfw{max-width:640px;margin:0 auto}\n.mfh{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:10px;font-family:var(--mono);font-size:13px;line-height:1.5}\n.mfh .t{font-weight:700;letter-spacing:.04em}\n.mfh .r{display:flex;gap:8px;justify-content:space-between}\n.mfh .c{color:var(--muted)}\n.mfh summary{cursor:pointer;color:var(--muted);font-size:12px;margin-top:4px;min-height:28px;display:flex;align-items:center}\n.mfh .rte{word-break:break-word;font-size:12.5px;padding:4px 0}\n.nxc{background:var(--accent-bg);border:1px solid var(--accent);border-radius:12px;padding:8px 0 0;margin-bottom:8px;overflow:hidden;font-family:var(--mono)}\n.nxc .top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 8px 8px 12px}\n.nxc .k{font-family:var(--sans);font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}\n.nxc .v{font-size:21px;font-weight:700;margin-top:2px;line-height:1.3}\n.nxc .s{font-size:12px;color:var(--muted)}\n.nxc .btns{display:flex;flex-direction:column;align-items:flex-end;gap:4px}\n.nxc .pbtn{min-width:84px;height:56px;border-radius:12px;border:1px solid var(--accent);background:var(--accent);color:#04121c;font-size:16px;font-weight:700;font-family:var(--sans)}\n.nxc .pbtn:active{filter:brightness(1.2)}\n.nxc .ubtn{min-height:30px;font-size:12px;padding:0 10px;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--text)}\n.sumln{display:flex;gap:12px;flex-wrap:wrap;font-family:var(--mono);font-size:12px;color:var(--muted);margin:0 2px 10px}\n.sumln b{color:var(--text)}\n.mfe{font-size:12px;color:var(--bad);min-height:0;margin:0 2px}\n.lh{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:46px;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);cursor:pointer;user-select:none;-webkit-user-select:none;margin-bottom:8px;touch-action:manipulation}\n.lh .t{font-weight:700;letter-spacing:.06em;font-size:13px;font-family:var(--mono)}\n.lh .sm{font-size:12px;color:var(--muted);font-family:var(--mono);margin-left:auto}\n.lh .ch{color:var(--muted);font-size:14px;transition:transform .15s}\n.lw.col .lh .ch{transform:rotate(-90deg)}\n.lw.col .lb{display:none}\n.mfl{border:1px solid var(--line);border-radius:12px;background:var(--panel)}\n.mg{display:grid;grid-template-columns:36px minmax(40px,1.2fr) minmax(24px,.7fr) minmax(26px,.8fr) minmax(46px,1.3fr) minmax(28px,.7fr) minmax(46px,1.3fr) minmax(38px,.9fr);gap:3px;align-items:center;padding:0 5px 0 0}\n.mg.l1{min-height:46px}\n.mg.l2{padding:0 5px 7px 0;font-size:11px;color:var(--muted);font-family:var(--mono)}\n.mg.l2 .ll{grid-column:2 / span 3;white-space:nowrap;overflow:hidden}\n.mg.l2 .lt{grid-column:5;text-align:center;white-space:nowrap}\n.mg.l2 .fb{grid-column:7}\n.mg.l2 .bn{grid-column:8;white-space:nowrap}\n.mg.l2 .nb{grid-column:1;justify-self:center}\n.mg.mh{font-size:11px;color:var(--muted);border-bottom:1px solid var(--line);padding:6px 5px 7px 0;background:var(--panel2);border-radius:11px 11px 0 0;position:sticky;top:var(--hdrh,96px);z-index:4}\n.nxc .mg.mh{position:static;background:transparent;border-radius:0}\n.mg>span,.mg>div{white-space:nowrap;min-width:0}\n.mg .nm2{font-family:var(--mono);font-size:15px;font-weight:700;cursor:pointer;align-self:stretch;display:flex;align-items:center;overflow:hidden}\n.mg .mc2,.mg .di2{font-family:var(--mono);font-size:14px;cursor:pointer;align-self:stretch;display:flex;align-items:center}\n.mg .tm2{text-align:center;font-family:var(--mono);font-size:13px}\n.mg .fu2{display:flex;flex-direction:column;line-height:1.2;font-family:var(--mono);font-size:13px}\n.mg .fu2 small{font-size:10.5px}\n.mw{border-bottom:1px solid var(--line)}\n.mw:last-child{border-bottom:0}\n.mw.passed{opacity:.5}\n.mw.next{background:var(--accent-bg);box-shadow:inset 3px 0 0 var(--accent)}\n.mw.pseudo .nm2{font-size:13px;color:var(--muted)}\n.nxc .mw{border-bottom:0;background:transparent;box-shadow:none;opacity:1}\n.mfw input.bx{width:100%;height:30px;min-height:0;border:1px solid var(--line);border-radius:4px;background:var(--panel2);color:var(--text);font-family:var(--mono);font-size:9px;text-align:center;padding:0;margin:0;min-width:0}\n.mfw input.bx::placeholder{font-size:9px;color:var(--muted)}\n.mfw input.bx:focus{border-color:var(--accent);box-shadow:0 0 0 1.5px var(--accent)}\n.mfw input.bx.cal{color:var(--muted)}\n.mfw input.bx.ed{border-color:var(--warn);color:var(--warn)}\n.mfw input.bx.at{color:var(--accent)}\n.mcb{align-self:stretch;display:flex;align-items:center;justify-content:center;cursor:pointer;background:none;border:0;padding:0}\n.mo{width:26px;height:26px;border-radius:50%;border:1.5px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:14px;color:transparent;pointer-events:none}\n.mw.next .mo,.nxc .mo{border-color:var(--accent)}\n.mw.passed .mo{background:var(--good);border-color:var(--good);color:#04180f}\n.mok{color:var(--good)}.mlo{color:var(--warn)}.mbd{color:var(--bad)}\n.mw .noterow{padding:2px 8px 6px 40px}\n.mw .notebtn{position:static;opacity:.6}\n.mw .notebtn.has{opacity:1;color:var(--warn)}\n.lcl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px}\n.lcl label{font-size:13px;color:var(--muted);display:flex;align-items:center;gap:6px}\n.lcl input.t4{width:64px}\n";
var HTML = "<div id=\"top\" class=\"hide\">\n  <div class=\"bar\">\n    <span class=\"brand\">Nav Log</span>\n    <div class=\"flt\" id=\"fltInfo\"></div>\n    <span id=\"chkPill\" class=\"chk-pill\"></span>\n    <span class=\"zulu\" id=\"zulu\">----Z</span>\n    <button class=\"btn\" id=\"btnView\" hidden>View PDF</button>\n    <button class=\"btn\" id=\"btnTheme\" title=\"Day / night\">&#9728;</button>\n  </div>\n  <nav class=\"tabs\" id=\"tabs\"></nav>\n</div>\n<main id=\"main\">\n  <div id=\"empty\">\n    <h1>Digital Nav Log</h1>\n    <p>Load the flight plan PDF on the Preflight tab and it becomes the interactive nav log here.</p>\n    <div class=\"drop\" id=\"drop\">\n      <div class=\"ic\">\u2708\ufe0e</div>\n      <p style=\"color:var(--text);font-weight:600;margin:6px 0\">No flight plan loaded</p>\n      <p>Go to Preflight and tap Load flight plan PDF.</p>\n      <p style=\"font-size:12px;margin-top:14px\">Reads the OPERATIONAL FLIGHTPLAN pages from the briefing package. The file never leaves this device.</p>\n    </div>\n    <div id=\"emptyErr\"></div>\n    <div class=\"recent\" id=\"recent\"></div>\n  </div>\n  <div id=\"view\" class=\"hide\"></div>\n</main>\n<input type=\"file\" id=\"file\" accept=\"application/pdf,.pdf\" class=\"hide\">\n<div id=\"busy\" class=\"hide\"><div id=\"busyMsg\">Reading\u2026</div></div>"
var api = {};
var mounted = false;
api.mount = function (host) {
  if (mounted) return; mounted = true;
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + CSS + '</style><div class="nl">' + HTML + '</div>';
'use strict';

/* ======================= utilities ======================= */
var $ = function (s, r) { return (r || root).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var store = {
  get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};
var pdfdb = {
  open: function () { return new Promise(function (res, rej) { try { var r = indexedDB.open('navlog-pdf', 1); r.onupgradeneeded = function () { r.result.createObjectStore('pdf'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); },
  tx: function (mode, fn) { return pdfdb.open().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('pdf', mode), st = t.objectStore('pdf'), out = fn(st); t.oncomplete = function () { db.close(); res(out && out.result); }; t.onerror = t.onabort = function () { db.close(); rej(t.error); }; }); }); },
  put: function (k, v) { return pdfdb.tx('readwrite', function (st) { return st.put(v, k); }); },
  get: function (k) { return pdfdb.tx('readonly', function (st) { return st.get(k); }); },
  del: function (k) { return pdfdb.tx('readwrite', function (st) { return st.delete(k); }); },
  clear: function () { return pdfdb.tx('readwrite', function (st) { return st.clear(); }); }
};
function pad(n, l) { return String(n).padStart(l || 2, '0'); }
function fmtZ(min) { min = ((Math.round(min) % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + pad(min % 60) + 'Z'; }
function fmtHM(min) { var s = min < 0 ? '-' : ''; min = Math.abs(Math.round(min)); return s + Math.floor(min / 60) + ':' + pad(min % 60); }
function parseHHMM(s) {
  var d = String(s || '').replace(/\D/g, '');
  if (d.length < 3 || d.length > 4) return null;
  d = d.padStart(4, '0');
  var h = +d.slice(0, 2), m = +d.slice(2);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}
function nowMin() { var d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
function nowZ() { var m = nowMin(); return pad(Math.floor(m / 60)) + pad(m % 60); }
function sgn(n) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n); }
function fmtN(n) { return n == null ? '' : String(n); }
function fk(n) { return n == null || isNaN(n) ? '' : (Math.round(n / 100) / 10).toFixed(1); }
function sgnk(n) { var k = Math.round(n / 100) / 10; return (k > 0 ? '+' : k < 0 ? '\u2212' : '\u00b1') + Math.abs(k).toFixed(1); }
function fuelIn(s) { var x = parseFloat(String(s == null ? '' : s).replace(/,/g, '')); if (isNaN(x)) return null; return Math.round(x < 1000 ? x * 1000 : x); }
function thou(n) { return fk(n); }   // fuel shown FMS-style: k lb, one decimal
function satTxt(s) { if (!s || s === '---') return ''; return (s[0] === 'M' ? '−' : '+') + s.slice(1); }
function flNum(fl) { var m = /^F(\d{3})$/.exec(fl || ''); return m ? parseInt(m[1], 10) : null; }
function copyText(t, btn) {
  function done() { if (btn) { var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = o; }, 1200); } }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
  function fallback() {
    var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = 0;
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); done();
  }
}

/* ======================= state ======================= */
var F = null;            // parsed flight
var ST = null;           // user entries for this flight
var KEY = null;
var TAB = 'nav';
var W = [];              // main-log waypoints
var wpIndex = {};        // event index -> waypoint index

function newState() { return { off: '', pass: {}, eta: {}, note: {}, chk: {}, txt: {}, hidePseudo: false, hidePassed: false, detail: false, logCol: false }; }
function saveState() { if (KEY) store.set('navlog:s:' + KEY, ST); }
function flightKey(f) { var h = f.header; return [h.flightKey, h.dateLocal, h.tail, 'R' + h.release].join('|'); }

function setFlight(parsed, persist) {
  F = parsed; KEY = flightKey(F);
  ST = Object.assign(newState(), store.get('navlog:s:' + KEY) || {});
  if (!ST.off) ST.off = F.header.offZ;
  W = []; wpIndex = {};
  F.navlogs.forEach(function (log) {
    log.events.forEach(function (e, i) { e._id = log._n + ':' + i; });
  });
  updView();
  F.navlogs[0].events.forEach(function (e, i) { if (e.type === 'wp') { wpIndex[i] = W.length; e._w = W.length; W.push(e); } });
  if (persist) {
    var rec = store.get('navlog:recent') || [];
    rec = rec.filter(function (r) { return r.key !== KEY; });
    rec.unshift({ key: KEY, title: F.header.callsign + '  ' + F.header.dep.icao + '→' + F.header.arr.icao, date: F.header.dateLocal, saved: Date.now(), type: F.header.type, tail: F.header.tail });
    rec.slice(5).forEach(function (r) { store.del('navlog:f:' + r.key); store.del('navlog:s:' + r.key); pdfdb.del(r.key).catch(function () {}); });
    rec = rec.slice(0, 5);
    store.set('navlog:f:' + KEY, F); store.set('navlog:recent', rec);
    saveState();
    try {
      var okc = F.checks.filter(function (c) { return c.ok; }).length;
      renderPre();
      window.dispatchEvent(new CustomEvent('navlogloaded', { detail: { h: F.header, fms: { weights: F.fms && F.fms.weights, cruiseFL: F.fms && F.fms.cruiseFL }, routing: { dist: F.routing && F.routing.dist, ci: F.routing && F.routing.ci, perf: F.routing && F.routing.perf }, checks: [okc, F.checks.length], etops: F.etopsAnalysis || null, ladder: F.ladder || [], lastFuel: W.length ? W[W.length - 1].fuel : null, redispatch: !!F.redispatch } }));
    } catch (e) {}
  }
  computeSuspects();
  showApp();
}

/* ======================= timing maths ======================= */
function offMin() { var m = parseHHMM(ST.off); return m == null ? parseHHMM(F.header.offZ) : m; }
function planAbs(i) { return offMin() + W[i].etMin; }
function ataAbs(i) {
  var p = ST.pass[i]; if (!p || !p.ata) return null;
  var m = parseHHMM(p.ata); if (m == null) return null;
  var plan = planAbs(i), best = m, bd = 1e9;
  for (var k = -1; k <= 2; k++) { var c = m + 1440 * k, d = Math.abs(c - plan); if (d < bd) { bd = d; best = c; } }
  return best;
}
function lastTimed() { for (var i = W.length - 1; i >= 0; i--) if (ataAbs(i) != null) return i; return -1; }
function lastFueled() { for (var i = W.length - 1; i >= 0; i--) { var p = ST.pass[i]; if (p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel)) return i; } return -1; }
function nearAbs(m, plan) { var best = m, bd = 1e9; for (var k = -1; k <= 2; k++) { var c = m + 1440 * k, d = Math.abs(c - plan); if (d < bd) { bd = d; best = c; } } return best; }
function etaOvrAbs(i) { var s2 = ST.eta && ST.eta[i]; if (!s2) return null; var m = parseHHMM(s2); return m == null ? null : nearAbs(m, planAbs(i)); }
/* Estimated times and carried fuel: every fix after a typed ATA (or typed ETA) is that time plus the planned minutes between the fixes;
   fuel typed at a fix moves every later fix by the same difference from plan. */
function mflCalc() {
  var est = [], d = [], anc = null, ancEt = 0, lastD = null;
  for (var i = 0; i < W.length; i++) {
    var v = ataAbs(i); if (v == null) v = etaOvrAbs(i);
    if (v != null) { anc = v; ancEt = W[i].etMin; }
    est[i] = anc == null ? planAbs(i) : anc + (W[i].etMin - ancEt);
    var p = ST.pass[i];
    if (p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel) && W[i].fuel != null) lastD = +p.fuel - W[i].fuel;
    d[i] = lastD;
  }
  return { est: est, d: d };
}
function estAbs(i) { return mflCalc().est[i]; }
function nextIdx() { for (var i = 0; i < W.length; i++) if (!ST.pass[i] && !W[i].pseudo) return i; return -1; }
function firstOpenIdx() { for (var i = 0; i < W.length; i++) if (!ST.pass[i]) return i; return -1; }

/* ======================= rendering: shell ======================= */
var TABS = [];
function buildTabs() {
  TABS = [['nav', 'Nav Log'], ['fuel', 'Fuel'], ['route', 'Route']];
  if (F.etopsAnalysis || F.navlogs[0].events.some(function (e) { return e.type === 'etops' || e.type === 'cp'; })) TABS.push(['etops', 'ETOPS']);
  if (F.navlogs.length > 1) TABS.push(['alt', 'Alternate']);
  TABS.push(['notes', 'Remarks & Raw']);
}
function renderTop() {
  var h = F.header;
  $('#fltInfo').innerHTML =
    '<b>' + esc(h.callsign) + '</b><span class="rt">' + esc(h.dep.icao) + ' → ' + esc(h.arr.icao) + '</span>' +
    '<span class="sub">' + esc(h.type) + ' · ' + esc(h.tail) + ' · ' + esc(h.dateLocal) + ' · REL ' + esc(h.release) + '</span>';
  var okc = F.checks.filter(function (c) { return c.ok; }).length;
  var pill = $('#chkPill');
  pill.className = 'chk-pill ' + (okc === F.checks.length ? 'ok' : 'bad');
  pill.textContent = (okc === F.checks.length ? '✓ ' : '⚠ ') + 'Parse ' + okc + '/' + F.checks.length;
  pill.title = 'Tap for details';
  buildTabs();
  $('#tabs').innerHTML = TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (t[0] === TAB ? 'on' : '') + '">' + t[1] + '</button>'; }).join('');
  requestAnimationFrame(function () { host.style.setProperty('--hdrh', $('#top').offsetHeight + 'px'); });
}
function showApp() {
  $('#empty').classList.add('hide'); $('#view').classList.remove('hide'); $('#top').classList.remove('hide');
  if (!TABS.length || !TABS.some(function (t) { return t[0] === TAB; })) TAB = 'nav';
  renderTop(); renderTab(); host.scrollTo(0, 0);
}
function showEmpty(err) {
  try { renderPre(); } catch (e1) {}
  try { var vb = $('#btnView'); if (vb) vb.hidden = true; } catch (e0) {}
  $('#top').classList.add('hide'); $('#view').classList.add('hide'); $('#empty').classList.remove('hide');
  $('#emptyErr').innerHTML = err ? '<div class="err"><b>Couldn’t read that file.</b><br>' + esc(err) + '</div>' : '';
  var rec = store.get('navlog:recent') || [];
  $('#recent').innerHTML = rec.length ? '<h3>Recent flights on this device</h3>' + rec.map(function (r) {
    return '<button data-recent="' + esc(r.key) + '"><span><span class="t">' + esc(r.title) + '</span> <span class="d">' + esc(r.type) + ' ' + esc(r.tail) + '</span></span><span class="d">' + esc(r.date) + '</span></button>';
  }).join('') + '<div style="margin-top:10px"><button class="btn" id="clearRecent">Clear recent flights</button></div>' : '';
}
function renderTab() {
  var v = $('#view');
  var fn = { nav: renderNav, fuel: renderFuel, route: renderRoute, etops: renderEtops, alt: renderAlt, notes: renderNotes }[TAB];
  v.innerHTML = '';
  fn(v);
  $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === TAB); });
  if (TAB === 'nav') refreshDynamic();
}

/* ======================= NAV LOG ======================= */
function hdrRow() {
  return '<div class="hdr"><div class="c-chk"></div><div class="c-awy">AWY</div><div class="c-name">Waypoint<small>coordinates · name</small></div>' +
    '<div class="c-dist">Dist<small>remain</small></div><div class="c-et">ET<small>zone min</small></div>' +
    '<div class="c-eta">Est Z<small>(plan)</small></div><div class="c-ata">ATA Z</div><div class="c-fl">FL<small>MOR</small></div><div class="c-mach">Mach</div>' +
    '<div class="c-gs">GS<small>TAS</small></div><div class="c-fuel">Fuel plan<small>burn · k lb</small></div><div class="c-act">Fuel act<small>k lb · Δ plan</small></div></div>';
}
var SUSP = {};
function computeSuspects() {
  SUSP = {};
  var bad = {};
  (F.checks || []).forEach(function (c) { if (!c.ok) bad[c.name] = true; });
  if (!bad['Every waypoint has position / ET / fuel'] && !bad['Leg distances add up'] && !bad['Fuel burn is continuous']) return;
  function add(i, t) { (SUSP[i] = SUSP[i] || []).push(t); }
  for (var i = 0; i < W.length; i++) {
    var w = W[i], p = i ? W[i - 1] : null;
    if (bad['Every waypoint has position / ET / fuel'] && (w.fuel == null || w.etMin == null || w.lat == null)) add(i, 'Some values for this fix could not be read. Check it against the PDF.');
    if (!p) continue;
    if (bad['Leg distances add up'] && w.zoneDist != null && p.remDist != null && w.remDist != null && Math.abs(w.zoneDist - (p.remDist - w.remDist)) > 2)
      add(i, 'Leg distance does not tie: printed ' + w.zoneDist + ' NM, but remaining distance drops ' + (p.remDist - w.remDist) + ' NM.');
    if (bad['Fuel burn is continuous'] && w.fuel != null && p.fuel != null && w.zbo != null && Math.abs(p.fuel - w.zbo - w.fuel) > 2)
      add(i, 'Fuel does not tie: previous fix ' + fmtN(p.fuel) + ' minus burn ' + fmtN(w.zbo) + ' is ' + fmtN(p.fuel - w.zbo) + ', printed ' + fmtN(w.fuel) + '. The error may be here or at the previous fix.');
  }
}
function wpRow(w, ro) {
  var i = w._w;
  function dd(x) { return x === '---' ? '' : x; }
  var flv = flNum(w.fl);
  var phase = w.fl === 'CLB' ? '<span class="phase clb">CLB</span>' : w.fl === 'DSC' ? '<span class="phase dsc">DSC</span>' : (flv != null ? '<span class="big">' + flv + '</span>' : '<span class="sm">–</span>');
  var nameTxt = w.pseudo ? esc(w.ident) : esc(w.ident);
  var desc = (w.desc && w.desc !== w.ident) ? w.desc : '';
  var sat = satTxt(w.sat);
  var gsTas = w.gs != null ? '<div class="big">' + w.gs + '</div><div class="sm">' + w.tas + '</div>' : '<div class="sm">–</div>';
  var mach = w.mach != null ? '.' + pad(Math.round(w.mach * 1000), 3) : '';
  var wind = w.wind && w.wind !== '---/---' ? w.wind : '';
  var h = '<div class="wp' + (w.pseudo ? ' pseudo' : '') + '" id="w' + i + '" data-w="' + i + '">' +
    '<div class="c-chk">' + (ro ? '' : '<button class="passbtn" data-pass="' + i + '" aria-label="Mark passed">✓</button>') + '</div>' +
    '<div class="c-awy awy">' + esc(w.airway) + '</div>' +
    '<div class="c-name"><div class="rn">' + nameTxt + (w.extra ? '<span class="ex">' + esc(w.extra) + '</span>' : '') + '</div>' +
      (SUSP[i] ? '<div class="susp">⚠ ' + SUSP[i].map(esc).join(' ⚠ ') + '</div>' : '') +
      '<div class="pos">' + esc(w.latStr.replace(/^([NS])(\d{2})/, '$1$2°')) + ' ' + esc(w.lonStr.replace(/^([EW])(\d{3})/, '$1$2°')) + (desc ? ' · ' + esc(desc) : '') + '</div></div>' +
    '<div class="c-dist"><span class="lab">Dist / Rem</span><div class="big">' + fmtN(w.zoneDist) + '</div><div class="sm">' + fmtN(w.remDist) + '</div></div>' +
    '<div class="c-et"><span class="lab">ET</span><div class="big">' + esc(w.et) + '</div><div class="sm">' + (w.zoneMin ? fmtN(w.zoneMin) + 'm' : '') + '</div></div>' +
    '<div class="c-eta eta">' + (ro ? '' : '<span class="lab">Est Z</span><div class="big" data-eta></div><div class="sm" data-plan></div>') + '</div>' +
    '<div class="c-ata">' + (ro ? '' : '<span class="lab">ATA Z</span><input type="text" class="t4" inputmode="numeric" maxlength="5" placeholder="----" data-ata="' + i + '"><div class="delta" data-dt></div>') + '</div>' +
    '<div class="c-fl"><span class="lab">FL</span>' + phase + '<div class="sm">' + esc(dd(w.mor)) + '</div></div>' +
    '<div class="c-mach"><div class="big">' + mach + '</div></div>' +
    '<div class="c-gs"><span class="lab">GS / TAS</span>' + gsTas + '</div>' +
    '<div class="c-fuel"><span class="lab">Fuel / Burn</span><div class="big">' + fk(w.fuel) + '</div><div class="sm">' + (w.zbo ? '−' + fk(w.zbo) : '') + '</div></div>' +
    '<div class="c-act">' + (ro ? '' : '<span class="lab">Fuel actual</span><div class="actwrap"><input type="text" class="t4" inputmode="decimal" maxlength="6" placeholder="---" data-fuel="' + i + '"><div class="delta" data-df></div></div>') + '</div>' +
    (ro ? '' : '<button class="notebtn" data-note="' + i + '" title="Note">✎</button>') +
    '</div>';
  return h;
}
function evRow(e, ro) {
  var id = e._id;
  if (e.type === 'fir') {
    return '<div class="ev fir"><span class="ic">◇</span><span>ENTERING FIR <b>' + esc(e.icao) + '</b> ' + esc(e.name) + ' <span style="color:var(--muted)">(' + esc(e.region) + ')</span></span>' +
      (ro ? '' : '<input type="text" placeholder="---" data-txt="' + id + '" value="' + esc((ST.txt || {})[id] || '') + '">') + '</div>';
  }
  if (e.type === 'etops') {
    return '<div class="ev etops"><span class="ic">▲</span><span class="tag" style="color:var(--good)">ETOPS ' + esc(e.kind) + '</span><b class="mono">' + esc(e.apt) + '</b>' +
      '<span class="mono">ET ' + esc(e.et) + ' · ' + e.distRem + ' NM to go · ' + esc(e.latStr) + ' ' + esc(e.lonStr) + ' · fuel ' + fk(e.fuel) + '</span></div>';
  }
  if (e.type === 'cp') {
    var alts = e.alts.map(function (a) { return esc(a.apt) + ' ' + a.dist + ' NM'; }).join(' / ');
    return '<div class="ev cp"><span class="ic">◆</span><span class="tag" style="color:var(--warn)">CP-' + e.n + '</span><b class="mono">' + alts + '</b>' +
      '<span class="mono">ET ' + esc(e.et) + ' · ' + esc(e.latStr) + ' ' + esc(e.lonStr) + ' · fuel rem ' + fk(e.fuelRem) + ' / req ' + fk(e.fuelReq) + '</span></div>';
  }
  if (e.type === 'check') {
    return '<div class="ev check"><label><input type="checkbox" data-chk="' + id + '"' + (ST.chk[id] ? ' checked' : '') + (ro ? ' disabled' : '') + '><span>' + esc(e.text) + '</span></label></div>';
  }
  if (e.type === 'class2') {
    var items = e.items.map(function (it, k) {
      var cid = id + '.' + k;
      var hf = /^HF FREQ PRI_*\s+SEC_*$/.test(it);
      if (hf) return '<div class="hf"><span>HF FREQ</span><span>PRI</span><input type="text" data-txt="' + cid + 'p" value="' + esc((ST.txt || {})[cid + 'p'] || '') + '"><span>SEC</span><input type="text" data-txt="' + cid + 's" value="' + esc((ST.txt || {})[cid + 's'] || '') + '"></div>';
      return '<label class="' + (ST.chk[cid] ? 'done' : '') + '"><input type="checkbox" data-chk="' + cid + '"' + (ST.chk[cid] ? ' checked' : '') + '><span>' + esc(it) + '</span></label>';
    }).join('');
    return '<div class="c2 ' + e.kind + '"><h4>' + esc(e.title) + '</h4><div class="cl">' + items + '</div></div>';
  }
  return '<div class="ev check"><span class="ic">•</span><span>' + esc(e.text) + '</span></div>';
}
function renderLog(log, ro) {
  var h = '<div class="navwrap">' + hdrRow();
  log.events.forEach(function (e) {
    if (e.type === 'wp') h += wpRow(e, ro);
    else h += evRow(e, ro);
  });
  return h + '</div>';
}
var cardKey = '';
function mfHead() {
  return '<div class="mg mh"><span></span><span>WPT</span><span>MC</span><span>DIST</span><span style="text-align:center">ETA</span><span style="text-align:center">TIME</span><span style="text-align:center">ATA</span><span>FUEL</span></div>';
}
function mflHeader() {
  var h = F.header, rt = (F.atc && F.atc.route) || '';
  return '<div class="mfh"><div class="t">MASTER FLIGHT LOG</div>' +
    '<div class="r"><span>' + esc(h.flightKey) + '</span><span>' + esc(h.dateLocal) + '</span><span>' + esc(h.dep.icao) + '/' + esc(h.dep.iata) + '</span></div>' +
    '<div class="r c"><span>OUT ' + esc(h.outZ) + 'Z</span><span>OFF ' + esc(h.offZ) + 'Z</span></div>' +
    '<div class="r"><span>' + esc(h.tail) + '/' + esc(h.nose) + '</span><span>' + esc(h.type) + '</span><span>' + esc(h.arr.icao) + '/' + esc(h.arr.iata) + '</span></div>' +
    '<div class="r c"><span>ON ' + esc(h.onZ) + 'Z</span><span>IN ' + esc(h.inZ) + 'Z</span></div>' +
    '<div style="margin-top:6px">RLS: ' + esc(h.release) + '</div>' +
    (rt ? '<details><summary>Route as filed (tap to expand)</summary><div class="rte">' + esc(rt) + '</div></details>' : '') +
    (F.routing && F.routing.dist != null ? '<div>DIST: ' + F.routing.dist + 'NM</div>' : '') + '</div>';
}
function mflRow(w, card) {
  var i = w._w, pos = esc((w.latStr || '') + ' ' + (w.lonStr || ''));
  var circ = card ? '<button class="mcb" data-passcard="1" aria-label="Pass"><span class="mo">✓</span></button>'
    : '<button class="mcb" data-pass="' + i + '" aria-label="Mark passed"><span class="mo">✓</span></button>';
  var tap = card ? '' : ' data-tap="' + i + '"';
  var ata = card ? '<input type="text" class="bx at" id="sAta" inputmode="numeric" maxlength="5" placeholder="----" aria-label="ATA Z">'
    : '<input type="text" class="bx at" inputmode="numeric" maxlength="5" placeholder="----" data-ata="' + i + '" aria-label="ATA Z">';
  var fob = card ? '<input type="text" class="bx" id="sFob" inputmode="decimal" maxlength="6" placeholder="FOB" aria-label="FOB k lb">'
    : '<input type="text" class="bx" inputmode="decimal" maxlength="6" placeholder="FOB" data-fuel="' + i + '" aria-label="FOB k lb">';
  return '<div class="mg l1">' + circ + '<span class="nm2"' + tap + '>' + esc(w.ident) + '</span><span class="mc2"' + tap + '>' + esc(w.mc) + '</span><span class="di2"' + tap + '>' + fmtN(w.zoneDist) + '</span>' +
    '<input type="text" class="bx cal" inputmode="numeric" maxlength="5" data-eta="' + i + '" aria-label="ETA Z"><span class="tm2">' + (w.zoneMin ? fmtN(w.zoneMin) : '') + '</span>' + ata + '<div class="fu2" data-fcell></div></div>' +
    '<div class="mg l2"><span class="nb">' + (card ? '' : '<button class="notebtn" data-note="' + i + '" title="Note">✎</button>') + '</span><span class="ll">' + pos + '</span><span class="lt" data-late></span><span class="fb">' + fob + '</span><span class="bn">' + (w.zbo ? '−' + fk(w.zbo) : '') + '</span></div>';
}
function mflLog(log) {
  var h = '<div class="mfl">' + mfHead();
  log.events.forEach(function (e) {
    if (e.type === 'wp') h += '<div class="mw' + (e.pseudo ? ' pseudo' : '') + '" id="w' + e._w + '" data-w="' + e._w + '">' + mflRow(e, false) + '</div>';
    else h += evRow(e, false);
  });
  return h + '</div>';
}
function renderNav(v) {
  var h = F.header, html = '<div class="mfw">';
  if (F.checks.some(function (c) { return !c.ok; })) {
    html += '<div class="warnbox"><b>Check this nav log against the PDF.</b> Some self-checks failed (tap “Parse” at the top for detail). Raw text is under “Remarks &amp; Raw”.</div>';
  }
  html += mflHeader();
  html += '<div class="nxc" id="nxc"></div><div class="mfe" id="mfe"></div><div class="sumln" id="sumln"></div>';
  html += '<div class="lw' + (ST.logCol ? ' col' : '') + '" id="lw"><div class="lh" data-lcol="1"><span class="t">WAYPOINTS</span><span class="sm" id="lsm"></span><span class="ch">▾</span></div><div class="lb">';
  html += '<div class="ctl"><label>Takeoff <input type="text" class="t4" id="offIn" inputmode="numeric" maxlength="5" value="' + esc(ST.off) + '"> Z</label>' +
    '<button class="btn small" id="offNow">Now</button><button class="btn small" id="offPlan" title="Reset to the release time">Plan ' + esc(h.offZ) + 'Z</button>' +
    '<span class="tog' + (ST.hidePseudo ? ' on' : '') + '" data-opt="hidePseudo">Hide T/C · T/D</span>' +
    '<span class="tog' + (ST.hidePassed ? ' on' : '') + '" data-opt="hidePassed">Hide passed</span>' +
    '<button class="btn small" id="jumpNext">↓ Next waypoint</button></div>';
  html += mflLog(F.navlogs[0]) + '</div></div></div>';
  cardKey = '';
  v.innerHTML = html;
  applyFilters();
}
function applyFilters() {
  var v = $('#view');
  v.classList.toggle('hp', !!ST.hidePseudo);
  $$('.mw[data-w]', v).forEach(function (r) {
    if (r.dataset.card) return;
    var i = +r.dataset.w;
    var hide = (ST.hidePseudo && W[i].pseudo) || (ST.hidePassed && ST.pass[i] && i !== lastPassedAny());
    r.classList.toggle('hide', !!hide);
  });
}
function lastPassedAny() { for (var i = W.length - 1; i >= 0; i--) if (ST.pass[i]) return i; return -1; }

function renderCard() {
  var el = $('#nxc'); if (!el) return;
  var nx = nextIdx(), lp = lastPassedAny(), key = nx + '|' + lp;
  if (key === cardKey && el.innerHTML) return;
  cardKey = key;
  var ub = lp >= 0 ? '<button class="ubtn" data-undo="1">Undo ' + esc(W[lp].ident) + '</button>' : '';
  if (nx >= 0) {
    var w = W[nx], tag = nx === 0 ? 'RWY ' + esc((F.fms && F.fms.tow && F.fms.tow.rwy) || '') : esc(w.airway);
    el.innerHTML = '<div class="top"><div><div class="k">' + (nx === 0 ? 'Departure' : 'Next waypoint') + '</div><div class="v">' + esc(w.ident) + ' <span style="font-size:14px;color:var(--muted)">' + tag + '</span></div><div class="s" data-nxsub></div></div>' +
      '<div class="btns"><button class="pbtn" data-passcard="1">✓ Pass</button>' + ub + '</div></div>' +
      mfHead() + '<div class="mw" data-w="' + nx + '" data-card="1">' + mflRow(w, true) + '</div>';
  } else {
    el.innerHTML = '<div class="top"><div><div class="k">Status</div><div class="v mok">Arrived</div><div class="s">All waypoints passed</div></div><div class="btns">' + ub + '</div></div>';
  }
}
function passCard() {
  var i = nextIdx(); if (i < 0) return;
  var a = $('#sAta'), f = $('#sFob'), e = $('#mfe'), av = a ? a.value.trim() : '', nv = '', fv = '';
  e.textContent = '';
  if (av) { nv = normHHMM(av); if (!nv) { e.textContent = 'Enter ATA as 4 digits, for example 1015.'; return; } }
  if (f && f.value.trim()) { var x = fuelIn(f.value); if (x == null) { e.textContent = 'Enter FOB in k lb, for example 104.5.'; return; } fv = String(x); }
  for (var k = 0; k < i; k++) if (!ST.pass[k]) ST.pass[k] = { ata: '', fuel: '', auto: true };
  ST.pass[i] = { ata: nv || nowZ(), fuel: fv, auto: false };
  if (i === 0) ST.off = ST.pass[0].ata;
  saveState(); applyFilters(); refreshDynamic();
  var oi = $('#offIn'); if (oi) oi.value = ST.off;
}
function undoLast() {
  var lp = lastPassedAny(); if (lp < 0) return;
  delete ST.pass[lp];
  for (var k = lp - 1; k >= 0 && ST.pass[k] && ST.pass[k].auto && !ST.pass[k].ata; k--) delete ST.pass[k];
  saveState(); applyFilters(); refreshDynamic();
}

function refreshDynamic() {
  if (TAB !== 'nav') return;
  var C = mflCalc(), nx = nextIdx(), last = W.length - 1, b = null;
  try { b = rsvBase(F); } catch (e) {}
  var minArr = b ? b.farLb + b.altLb : null;
  renderCard();
  $$('.mw[data-w]', $('#view')).forEach(function (r) {
    var i = +r.dataset.w, p = ST.pass[i], card = !!r.dataset.card, est = C.est[i], planT = planAbs(i);
    if (!card) { r.classList.toggle('passed', !!p); r.classList.toggle('next', i === nx); }
    var ei = $('[data-eta]', r);
    if (ei) {
      if (root.activeElement !== ei) ei.value = fmtZ(est).replace('Z', '');
      ei.className = 'bx ' + (ST.eta && ST.eta[i] && !(p && p.ata) ? 'ed' : 'cal');
    }
    var ai = $('[data-ata]', r); if (ai && root.activeElement !== ai) ai.value = p ? (p.ata || '') : '';
    var fi = $('[data-fuel]', r); if (fi && root.activeElement !== fi) fi.value = p && p.fuel !== '' && p.fuel != null && !isNaN(+p.fuel) ? fk(+p.fuel) : '';
    var late = Math.round(est - planT), lt = $('[data-late]', r);
    if (lt) { lt.textContent = late === 0 ? '' : (late > 0 ? '+' : '−') + Math.abs(late) + 'm'; lt.className = 'lt ' + (late > 0 ? 'mbd' : 'mok'); }
    var fc = $('[data-fcell]', r), d = C.d[i];
    if (fc) {
      if (d == null || W[i].fuel == null) fc.innerHTML = '<span>' + fk(W[i].fuel) + '</span>';
      else {
        var kd = Math.round(Math.abs(d) / 100) / 10, dir = kd === 0 ? 0 : (d > 0 ? 1 : -1);
        var cls = (minArr != null && W[last].fuel != null && W[last].fuel + d < minArr) ? 'mbd' : (dir < 0 ? 'mlo' : dir > 0 ? 'mok' : '');
        fc.innerHTML = '<span class="' + cls + '">' + fk(W[i].fuel + d) + '</span><small class="' + cls + '">' + (dir > 0 ? '▲' : dir < 0 ? '▼' : '•') + kd.toFixed(1) + '</small>';
      }
    }
    var nb = $('.notebtn', r);
    if (nb) nb.classList.toggle('has', !!(ST.note && ST.note[i]));
  });
  var sb = $('[data-nxsub]');
  if (sb && nx >= 0) sb.textContent = nx === 0 ? 'Tap ✓ when airborne · plan OFF ' + esc(F.header.offZ) + 'Z' : fmtZ(C.est[nx]) + ' · ' + (W[nx].zoneDist != null ? W[nx].zoneDist + ' NM · ' : '') + 'MC ' + W[nx].mc;
  var h = F.header, done = Object.keys(ST.pass).length;
  var sl = $('#sumln');
  if (sl && last >= 0) sl.innerHTML = '<span>ETA ' + esc(h.arr.icao) + ' <b>' + fmtZ(C.est[last]) + '</b></span><span>plan ' + fmtZ(planAbs(last)) + (h.onZ ? ' · sched ' + esc(h.onZ) + 'Z' : '') + '</span>';
  var ls = $('#lsm'); if (ls) ls.textContent = done + ' / ' + W.length + ' passed';
}

function togglePass(i) {
  if (ST.pass[i]) { for (var k = i; k < W.length; k++) delete ST.pass[k]; }
  else {
    for (var k2 = 0; k2 < i; k2++) if (!ST.pass[k2]) ST.pass[k2] = { ata: '', fuel: '', auto: true };
    ST.pass[i] = { ata: nowZ(), fuel: '', auto: false };
    if (i === 0) ST.off = ST.pass[0].ata;   // airborne: start the clock
  }
  saveState(); applyFilters(); refreshDynamic();
  var oi = $('#offIn'); if (oi) oi.value = ST.off;
}
function normHHMM(s) { var m = parseHHMM(s); return m == null ? '' : pad(Math.floor(m / 60)) + pad(m % 60); }

/* ======================= BRIEF ======================= */
function tr(k, v, cls) { return '<tr><td class="k">' + k + '</td><td class="' + (cls || '') + '">' + v + '</td></tr>'; }
var LIMIT = { A: 'Airport operating restriction', E: 'Max enroute terrain weight', F: 'Max fuel tank capacity', L: 'Max allowable landing weight', M: 'MEL restriction', P: 'FPM takeoff performance module', S: 'Structural limit', U: 'Dispatcher override', T: 'Takeoff limit weight' };
function perfCompare(t, l, dep, arr) {
  function cell(p, f) { return p && p.rwy ? f(p) : '<span style="color:var(--muted)">\u2013</span>'; }
  function row(k, f) { return '<tr><td class="k">' + k + '</td><td class="mono">' + cell(t, f) + '</td><td class="mono">' + cell(l, f) + '</td></tr>'; }
  return '<table class="kv perf2" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:38%"><col style="width:38%"></colgroup><tr><th></th><th>Takeoff ' + esc(dep) + '</th><th>Landing ' + esc(arr) + '</th></tr>' +
    row('Runway', function (p) { return 'RWY ' + esc(p.rwy) + (p.rwyLen ? '<br>' + esc(p.rwyLen) + ' ft' : ''); }) +
    row('OAT / QNH', function (p) { return esc(p.temp) + '\u00b0C<br>A' + esc(p.altim); }) +
    row('Wind', function (p) { return esc(p.wdir) + '/' + esc(p.wspd) + '<br>' + esc(p.comp || '') + ' \u00b7 XW' + esc(p.xw || '0'); }) +
    row('Flaps / surface', function (p) { return 'F' + esc(p.flaps) + ' \u00b7 ' + esc(p.surface || ''); }) +
    row('Anti-ice / bleeds', function (p) { return esc(p.antiIce || '') + ' \u00b7 AC ' + esc(p.bleed || '') + (p.enrtIce ? '<br>ENRT ICE' : ''); }) + '</table>';
}
/* ======================= FUEL ======================= */

// ── RESERVES (PERF INIT RSV) build: FAR scaled to 45 min + the highest alternate fuel + any extra, rounded up to 0.1 k lb ──
var RSV_KEY = 'navlog:rsv', rsvCtx = null, piCtx = null, PI_F = ['zfw', 'crz', 'ci', 'rsv', 'df'];
function rsvBase(G) {
  var L = (G && G.ladder) || [], icao = /^[A-Z0-9]{4}\/[A-Z0-9]{3}$/, far = null, alts = [];
  L.forEach(function (r, i) { if (r.label === 'FAR') far = r; else if (i > 0 && icao.test(r.label) && r.fuel > 0) alts.push(r); });
  if (!L[0] || !far) return null;
  alts.sort(function (a, b) { return b.fuel - a.fuel; });
  var m = /^(\d+):(\d+)$/.exec(far.time || '');
  return { dest: L[0].label, farRow: far, altRow: alts[0] || null, altN: alts.length, farLb: far.fuel, farMin: m ? (+m[1]) * 60 + (+m[2]) : 0, alt: alts[0] ? alts[0].label : '', altLb: alts[0] ? alts[0].fuel : 0 };
}
function rsvKey(G) { var h = G.header || {}; return [h.callsign, h.dateLocal, h.dep && h.dep.icao, h.arr && h.arr.icao].join('|'); }
function rsvOfp(b) { return { farLb: b.farLb, farMin: b.farMin, target: b.farMin, altLb: b.altLb, extra: 0 }; }
function rsvVals(G, b) {
  var v = rsvOfp(b), st = store.get(RSV_KEY);
  if (st && st.k === rsvKey(G) && st.v) ['farLb', 'farMin', 'target', 'altLb', 'extra'].forEach(function (f) { if (typeof st.v[f] === 'number') v[f] = st.v[f]; });
  return v;
}
function rsvCalc(v) {
  var farScaled = v.farMin > 0 ? Math.round(v.farLb * v.target / v.farMin) : 0, total = farScaled + v.altLb + v.extra;
  return { farScaled: farScaled, total: total, entry: (Math.ceil(total / 100) / 10).toFixed(1) };
}
function rsvEntry(G) { var b = rsvBase(G); return b ? rsvCalc(rsvOfp(b)).entry : null; }
function rsvNote(G) { var b = rsvBase(G); if (!b) return ''; var v = rsvOfp(b); return 'FAR ' + v.farLb + (b.alt ? ' + ' + b.alt.split('/')[0] + ' ' + v.altLb : '') + ' lb'; }
function rsvCard(G) {
  var b = rsvBase(G); if (!b) return '';
  var v = rsvVals(G, b), c = rsvCalc(v), fm = String(Math.floor(b.farMin / 60)).padStart(2, '0') + ':' + String(b.farMin % 60).padStart(2, '0');
  rsvCtx = { G: G, b: b, ofp: rsvOfp(b) };
  function row(id, name, small, val) { return '<div class="rr"><div class="rn">' + name + '<small id="rs_' + id + '">' + small + '</small></div><input type="number" inputmode="numeric" data-rsv="' + id + '" value="' + val + '"><button class="undo" data-undo="' + id + '" aria-label="Reset to OFP value">↺</button></div>'; }
  return '<h3 class="fold" role="button" tabindex="0">Reserves (RSV) build</h3><div class="rsv">' +
    row('farLb', 'FAR fuel on OFP (lb)', 'as printed (' + fm + ')', v.farLb) +
    row('farMin', 'FAR minutes on OFP', '00:45 domestic, 00:30 international', v.farMin) +
    row('target', 'Target FAR minutes', 'FOM 4.40.15: scale to 45', v.target) +
    '<div class="cl"><span id="rsScale"></span><b id="rsFar"></b></div>' +
    row('altLb', 'Alternate burn (lb)', esc(b.alt ? b.alt + (b.altN > 1 ? ' (highest of ' + b.altN + ' alternates)' : '') : 'none on OFP'), v.altLb) +
    row('extra', 'Extra added (lb)', 'your own add, default 0', v.extra) +
    '<div class="cl"><span>Total</span><b id="rsTotal"></b></div>' +
    '<div class="res"><small>Enter on PERF INIT RESERVES</small><div class="big" id="rsEntry">' + c.entry + '</div><div class="bad" id="rsMsg"></div><div class="wn" id="rsWarn"></div>' +
    '<button class="btn small" data-rsvreset="1">Reset all to OFP</button></div></div>';
}
function rsvRecalc() {
  if (!rsvCtx || !preRoot) return;
  var f = ['farLb', 'farMin', 'target', 'altLb', 'extra'], v = {}, ofp = rsvCtx.ofp, edited = false;
  f.forEach(function (k) { var i = preRoot.querySelector('[data-rsv="' + k + '"]'); v[k] = i ? (parseFloat(i.value) || 0) : ofp[k]; });
  var c = rsvCalc(v), q = function (id) { return preRoot.querySelector(id); };
  q('#rsFar').textContent = c.farScaled + ' lb';
  q('#rsScale').textContent = 'FAR x ' + (v.farMin ? (v.target / v.farMin).toFixed(2) : '-') + ' (' + v.target + '/' + v.farMin + ')';
  q('#rsTotal').textContent = c.farScaled + ' + ' + v.altLb + ' + ' + v.extra + ' = ' + c.total + ' lb';
  q('#rsEntry').textContent = c.entry;
  var long = c.entry.length > 4;
  q('#rsEntry').classList.toggle('badc', long);
  q('#rsMsg').textContent = long ? 'Too many characters for the CDU (max 4 incl. decimal)' : '';
  var w = [];
  if (v.farMin !== 30 && v.farMin !== 45) w.push('Unusual FAR minutes on OFP.');
  f.forEach(function (k) {
    var ed = v[k] !== ofp[k]; if (ed) edited = true;
    var i = preRoot.querySelector('[data-rsv="' + k + '"]'), u = preRoot.querySelector('[data-undo="' + k + '"]');
    if (i) i.classList.toggle('ed', ed); if (u) u.classList.toggle('show', ed);
  });
  if (edited) w.push('Edited from OFP values (orange).');
  q('#rsWarn').textContent = w.join(' ');
  var pr = q('#piRsv'); if (pr) pr.textContent = c.entry;
  if (edited) store.set(RSV_KEY, { k: rsvKey(rsvCtx.G), v: v }); else store.del ? store.del(RSV_KEY) : store.set(RSV_KEY, null);
}
function fuelParts(G) {
  var h = G.header, L = G.ladder, P = {};
  var key = { 'MIN T/O': 1, 'PLAN T/O': 1, 'PLAN GATE': 1, 'REMF': 1 };
  var rb = rsvBase(G);
  var rows = L.slice(0, L.length).filter(function (r, i) { return !/^CI (120|0)$|^PER 1K$/.test(r.label) && (i === 0 || key[r.label] || r.fuel !== 0); }).map(function (r, i) {
    var label = r.label;
    if (i === 0) label = '<b>' + esc(label) + '</b> <span style="color:var(--muted)">trip to destination</span>';
    else if (/^[A-Z0-9]{4}\/[A-Z0-9]{3}$/.test(r.label)) label = esc(label) + ' <span style="color:var(--muted)">alternate</span>';
    else label = esc(label);
    var inRsv = rb && (r === rb.farRow || r === rb.altRow);
    if (inRsv) label += ' <span class="tg2">IN RSV</span>';
    var zero = r.fuel === 0 && /^(N\/A|ADD|CF|UNSBL|00 PCT|CAPT)/.test(r.label);
    return '<tr class="' + (key[r.label] ? 'hl' : '') + (inRsv ? ' used' : '') + '" style="' + (zero ? 'opacity:.4' : '') + '"><td>' + label + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + thou(r.fuel) + '</td></tr>';
  }).join('');
  var ci = L.filter(function (r) { return /^CI (120|0)$/.test(r.label); });
  var per = L.filter(function (r) { return r.label === 'PER 1K'; })[0];
  P.ladderTitle = 'Fuel ladder (lb) – ' + esc(h.dep.icao) + ' → ' + esc(h.arr.icao);
  P.ladder = '<table class="kv fuelbig"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' + rows + '</table>';
  P.rdTitle = ''; P.rd = '';
  if (G.redispatch && G.ladderIntermediate && G.ladderIntermediate.length) {
    var rd = G.redispatch;
    P.rdTitle = 'Redispatch – ' + esc(rd.intermediate) + ' (intermediate destination)';
    P.rd = '<table class="kv"><tr><td class="k">Point of redispatch</td><td class="r mono">' + esc(rd.point) + '</td></tr>' +
      '<tr><td class="k">MINF at redispatch</td><td class="r mono">' + thou(rd.minf) + '</td></tr>' +
      '<tr><td class="k">PLNF at redispatch</td><td class="r mono">' + thou(rd.plnf) + '</td></tr></table>' +
      '<table class="kv fuelbig" style="margin-top:8px"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
      G.ladderIntermediate.filter(function (r) { return !(r.fuel === 0 && /^(N\/A|ADD|CF|UNSBL|CAPT)/.test(r.label)); }).map(function (r) {
        return '<tr class="' + (/^(MIN T\/O|PLAN T\/O|PLAN GATE|REMF)$/.test(r.label) ? 'hl' : '') + '"><td>' + esc(r.label) + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + thou(r.fuel) + '</td></tr>';
      }).join('') + '</table>';
  }
  P.ci = '<table class="kv"><tr><th>Option</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
    ci.map(function (r) { return '<tr><td>Fly CI ' + esc(r.label.replace('CI ', '')) + ' instead of ' + esc(G.routing.ci) + '</td><td class="r">' + esc(r.time) + '</td><td class="r">' + (r.fuel > 0 ? '+' : '') + thou(r.fuel) + '</td></tr>'; }).join('') +
    (per ? '<tr><td>Fuel burned per 1,000 lb extra TOGW</td><td class="r"></td><td class="r">' + thou(per.fuel) + '</td></tr>' : '') + '</table>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Time: + = minutes gained, − = lost. Fuel: + = extra burn.</div>';
  P.lcl = '<table class="kv"><tr><th>Apt</th><th class="r">Dist</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
    G.lclApt.map(function (a) { return '<tr><td class="mono">' + esc(a.apt) + '</td><td class="r">' + a.dist + '</td><td class="r">' + esc(a.time) + '</td><td class="r">' + thou(a.fuel) + '</td></tr>'; }).join('') + '</table>';
  P.alt = G.takeoffAlternate ? '<div class="mono">' + esc(G.takeoffAlternate.apt) + ' · ' + G.takeoffAlternate.dist + ' NM · ' + esc(G.takeoffAlternate.time) + ' · ' + thou(G.takeoffAlternate.fuel) + ' lb</div>' : '';
  P.cap = '<table class="kv">' + tr('Captain', esc(G.captain.name) || '<span style="color:var(--muted)">–</span>') + tr('Domicile', esc(G.captain.dom) || '<span style="color:var(--muted)">–</span>') + tr('Minimums', esc(G.captain.min) || '<span style="color:var(--muted)">–</span>') + '</table>';
  return P;
}
function renderFuel(v) {
  var h = F.header, P = fuelParts(F);
  var o = '<div class="grid"><div class="card"><h3>' + P.ladderTitle + '</h3>' + P.ladder + '</div>';
  if (P.rd) o += '<div class="card"><h3>' + P.rdTitle + '</h3>' + P.rd + '</div>';
  o += '<div>';
  o += '<div class="card"><h3>Cost index sensitivity</h3>' + P.ci + '</div>';
  o += '<div class="card" style="margin-top:12px"><h3>Local airports (situational awareness)</h3>' + P.lcl + '</div>';
  if (P.alt) o += '<div class="card" style="margin-top:12px"><h3>Takeoff alternate</h3>' + P.alt + '</div>';
  o += '<div class="card" style="margin-top:12px"><h3>Captain block</h3>' + P.cap + '</div>';
  o += '</div></div>';
  // gate fuel check
  var pg = F.fuel.planGate;
  if (pg) {
    o += '<div class="sec">Gate fuel check</div><div class="card"><div class="ctl" style="margin:0"><label>Fuel on board at gate (k lb) <input type="text" class="t4" style="width:100px" id="gateFuel" inputmode="decimal" value="' + esc(ST.gateFuel || '') + '"></label><span id="gateRes" class="mono"></span></div></div>';
  }
  v.innerHTML = o;
  var gf = $('#gateFuel');
  function upd() {
    var r = $('#gateRes'); if (!r || !gf) return;
    var n = fuelIn(gf.value);
    if (n == null) { r.textContent = 'Plan gate ' + thou(pg.fuel) + '  ·  min T/O + taxi ' + thou((F.fuel.minTO ? F.fuel.minTO.fuel : 0) + (F.fuel.taxi ? F.fuel.taxi.fuel : 0)); r.className = 'mono'; return; }
    var d = Math.round(n - pg.fuel), minGate = (F.fuel.minTO ? F.fuel.minTO.fuel : 0) + (F.fuel.taxi ? F.fuel.taxi.fuel : 0);
    r.innerHTML = 'Plan ' + thou(pg.fuel) + ' · <b class="' + (d < 0 ? 'bad' : 'good') + '">' + sgnk(d) + '</b> · vs min T/O + taxi ' + thou(minGate) + ': <b class="' + (n < minGate ? 'bad' : 'good') + '">' + sgnk(Math.round(n - minGate)) + '</b>';
  }
  if (gf) { gf.addEventListener('input', function () { ST.gateFuel = gf.value; saveState(); upd(); }); upd(); }
}

/* ======================= ROUTE ======================= */
function renderRoute(v) {
  var a = F.atc, h = F.header, o = '';
  o += '<div class="grid">';
  if (a) {
    o += '<div class="card wide"><h3>ATC filing (ICAO flight plan) <button class="btn small" style="float:right;margin-top:-6px" data-copy="route">Copy route</button></h3><div class="route" id="routeTxt">' + esc(a.route) + '</div></div>';
    o += '<div class="card"><h3>Filed flight plan</h3><table class="kv">' +
      tr('Callsign', esc(a.callsign || ''), 'mono') + tr('Aircraft / wake', esc(a.acType || '') + '/' + esc(a.wake || ''), 'mono') + tr('Departure', esc(a.dep || '') + ' ' + esc(a.etd || '') + 'Z', 'mono') +
      tr('Destination', esc(a.dest || '') + ' · EET ' + esc(a.eet || ''), 'mono') + tr('Alternate(s)', esc((a.alternates || []).join(', ')) || '–', 'mono') + '</table>' +
      '<h3 style="margin-top:12px">Equipment</h3><div class="mono" style="word-break:break-all;font-size:13px">' + esc(a.equip || '') + '</div></div>';
    o += '<div class="card"><h3>Field 18 / other info <button class="btn small" style="float:right;margin-top:-6px" data-copy="f18">Copy</button></h3><div class="mono" style="font-size:13px;word-break:break-word;line-height:1.6" id="f18Txt">' + esc(a.field18 || '') + '</div></div>';
  } else {
    o += '<div class="card wide"><h3>ATC filing</h3><div style="color:var(--muted)">No ICAO flight plan block was found.</div></div>';
  }
  o += '<div class="card wide"><h3>Ground track</h3>' + trackSvg() + '</div>';
  o += '<div class="card wide"><h3>Vertical profile (planned)</h3>' + profileSvg() + '</div>';
  o += '</div>';
  v.innerHTML = o;
}
function trackSvg() {
  var pts = W.map(function (w, i) { return { lat: w.lat, lon: w.lon, w: w, i: i }; });
  if (pts.length < 2) return '';
  var base = pts[0].lon;
  pts.forEach(function (p) { var d = p.lon - base; while (d > 180) d -= 360; while (d < -180) d += 360; p.x = d; });
  var minX = Math.min.apply(null, pts.map(function (p) { return p.x; })), maxX = Math.max.apply(null, pts.map(function (p) { return p.x; }));
  var minY = Math.min.apply(null, pts.map(function (p) { return p.lat; })), maxY = Math.max.apply(null, pts.map(function (p) { return p.lat; }));
  var midLat = (minY + maxY) / 2, k = Math.cos(midLat * Math.PI / 180);
  var spanX = Math.max((maxX - minX) * k, 0.5), spanY = Math.max(maxY - minY, 0.5);
  var Wd = 1000, Ht = Math.max(180, Math.min(420, Wd * spanY / spanX)), m = 40;
  var s = Math.min((Wd - 2 * m) / spanX, (Ht - 2 * m) / spanY);
  var ox = (Wd - spanX * s) / 2, oy = (Ht - spanY * s) / 2;
  function X(p) { return ox + (p.x - minX) * k * s; }
  function Y(p) { return Ht - oy - (p.lat - minY) * s; }
  var line = pts.map(function (p) { return X(p).toFixed(1) + ',' + Y(p).toFixed(1); }).join(' ');
  var done = lastPassedAny();
  var doneLine = done > 0 ? pts.slice(0, done + 1).map(function (p) { return X(p).toFixed(1) + ',' + Y(p).toFixed(1); }).join(' ') : '';
  var dots = '';
  pts.forEach(function (p, i) {
    var w = p.w;
    if (w.pseudo) { dots += '<rect x="' + (X(p) - 3) + '" y="' + (Y(p) - 3) + '" width="6" height="6" fill="var(--warn)" transform="rotate(45 ' + X(p) + ' ' + Y(p) + ')"/>'; return; }
    var big = i === 0 || i === pts.length - 1;
    dots += '<circle cx="' + X(p).toFixed(1) + '" cy="' + Y(p).toFixed(1) + '" r="' + (big ? 6 : 3.2) + '" fill="' + (ST.pass[i] ? 'var(--good)' : 'var(--accent)') + '"/>';
    if (big || (i % Math.max(1, Math.round(pts.length / 9)) === 0)) dots += '<text x="' + (X(p) + 8).toFixed(1) + '" y="' + (Y(p) - 8).toFixed(1) + '" font-size="13" fill="var(--text)">' + esc(w.ident.replace(/ .*/, '')) + '</text>';
  });
  F.navlogs[0].events.forEach(function (e) {
    if ((e.type === 'etops' || e.type === 'cp') && e.lat != null) {
      var p = { x: ((e.lon - base + 540) % 360) - 180, lat: e.lat };
      var col = e.type === 'cp' ? 'var(--warn)' : 'var(--good)';
      dots += '<path d="M' + X(p) + ' ' + (Y(p) - 8) + ' l7 12 h-14z" fill="' + col + '" opacity=".95"/>';
      dots += '<text x="' + (X(p) + 10) + '" y="' + (Y(p) + 16) + '" font-size="11" fill="' + col + '">' + (e.type === 'cp' ? 'CP-' + e.n : 'ETOPS ' + e.kind) + '</text>';
    }
  });
  return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" width="100%" style="max-height:440px;background:var(--panel2);border-radius:10px"><polyline points="' + line + '" fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<polyline points="' + line + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>' +
    (doneLine ? '<polyline points="' + doneLine + '" fill="none" stroke="var(--good)" stroke-width="3.2"/>' : '') + dots + '</svg>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Schematic only (no map). ◆ T/C, T/D · ▲ ETOPS / critical points · green = passed.</div>';
}
function profileSvg() {
  var first = W[0];
  var pts = [{ d: 0, fl: 0 }];
  W.forEach(function (w) {
    var f = flNum(w.fl);
    if (f != null) pts.push({ d: first.remDist - w.remDist, fl: f, name: w.pseudo ? w.ident : w.ident });
  });
  var last = W[W.length - 1];
  pts.push({ d: first.remDist, fl: 0 });
  var Wd = 1000, Ht = 260, ml = 46, mr = 14, mt = 14, mb = 28;
  var maxD = first.remDist, maxF = Math.max(100, Math.ceil(Math.max.apply(null, pts.map(function (p) { return p.fl; })) / 100) * 100);
  function X(d) { return ml + (Wd - ml - mr) * d / maxD; }
  function Y(f) { return mt + (Ht - mt - mb) * (1 - f / maxF); }
  var g = '';
  for (var f = 0; f <= maxF; f += 100) g += '<line x1="' + ml + '" x2="' + (Wd - mr) + '" y1="' + Y(f) + '" y2="' + Y(f) + '" stroke="var(--line)"/><text x="' + (ml - 6) + '" y="' + (Y(f) + 4) + '" font-size="11" fill="var(--muted)" text-anchor="end">' + (f ? 'FL' + f : '0') + '</text>';
  var line = pts.map(function (p) { return X(p.d).toFixed(1) + ',' + Y(p.fl).toFixed(1); }).join(' ');
  var mk = '';
  var di = lastPassedAny();
  if (di >= 0) { var dd = first.remDist - W[di].remDist; mk = '<line x1="' + X(dd) + '" x2="' + X(dd) + '" y1="' + mt + '" y2="' + (Ht - mb) + '" stroke="var(--good)" stroke-dasharray="4 3"/>'; }
  var xt = ''; for (var q = 0; q <= 4; q++) { var dv = Math.round(maxD * q / 4); xt += '<text x="' + X(dv) + '" y="' + (Ht - 8) + '" font-size="11" fill="var(--muted)" text-anchor="middle">' + dv + ' NM</text>'; }
  return '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" width="100%" style="background:var(--panel2);border-radius:10px">' + g + '<polyline points="' + line + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>' + mk + xt + '</svg>' +
    '<div style="font-size:12px;color:var(--muted);margin-top:6px">Drawn through the planned levels at T/C, step points and T/D; climb and descent are straight-line approximations.</div>';
}

/* ======================= ETOPS ======================= */
function renderEtops(v) {
  var E = F.etopsAnalysis, h = F.header, o = '<div class="grid">';
  o += '<div class="card"><h3>ETOPS</h3><table class="kv">' +
    tr('Rule', h.sys && h.sys.etopsMinutes ? h.sys.etopsMinutes + ' minute' : '–', 'mono') +
    tr('Alternates', esc(h.sys && h.sys.etopsChain ? h.sys.etopsChain : '–'), 'mono') +
    (E ? tr('Entry airport', esc(E.entryAirport), 'mono') + tr('Exit airport', esc(E.exitAirport), 'mono') : '') + '</table>';
  var evs = F.navlogs[0].events.filter(function (e) { return e.type === 'etops'; });
  if (evs.length) o += '<h3 style="margin-top:12px">Entry / exit points</h3><table class="kv"><tr><th></th><th>Apt</th><th class="r">ET</th><th class="r">NM to go</th><th class="r">Fuel</th></tr>' +
    evs.map(function (e) { return '<tr><td>' + esc(e.kind) + '</td><td class="mono">' + esc(e.apt) + '</td><td class="r">' + esc(e.et) + '</td><td class="r">' + e.distRem + '</td><td class="r">' + fk(e.fuel) + '</td></tr>'; }).join('') + '</table>';
  o += '</div>';
  if (E && E.windows.length) {
    o += '<div class="card"><h3>Earliest / latest arrival at ETOPS alternates</h3><table class="kv"><tr><th>Airport</th><th>Status</th><th class="r">Earliest</th><th class="r">Latest</th></tr>' +
      E.windows.map(function (w) { return '<tr><td class="mono">' + esc(w.apt) + '</td><td>' + esc(w.status) + '</td><td class="r">' + esc(w.from) + 'Z</td><td class="r">' + esc(w.to) + 'Z</td></tr>'; }).join('') + '</table></div>';
  }
  o += '</div>';
  if (E && E.cps.length) {
    o += '<div class="sec">Critical points</div><div class="cps">';
    E.cps.forEach(function (c) {
      var ev = F.navlogs[0].events.filter(function (e) { return e.type === 'cp' && e.n === c.n; })[0];
      var heads = '<tr><th></th>' + c.alts.map(function (a) { return '<th class="r" colspan="2">' + esc(a) + '</th>'; }).join('') + '</tr>';
      var fh = c.rows.filter(function (r) { return r.header; })[0];
      var body = c.rows.map(function (r) {
        if (r.header) return '<tr><th>FUEL (lb)</th>' + r.header.map(function (x) { return '<th class="r">' + esc(x) + '</th>'; }).join('') + '</tr>';
        var cells;
        if (r.values.length === c.alts.length * 2) cells = r.values.map(function (x) { return '<td class="r">' + esc(x.replace(/^0+(?=\d)/, '')) + '</td>'; }).join('');
        else cells = r.values.map(function (x) { return '<td class="r" colspan="2">' + esc(/^\d+$/.test(x) ? x.replace(/^0+(?=\d)/, '') : x) + '</td>'; }).join('');
        var strong = /TOTAL/.test(r.label);
        return '<tr' + (strong ? ' class="hl"' : '') + '><td>' + esc(r.label) + '</td>' + cells + '</tr>';
      }).join('');
      o += '<div class="card"><h3>CP-' + c.n + (ev ? ' · ET ' + esc(ev.et) : '') + ' · ' + esc(c.latStr) + ' ' + esc(c.lonStr) + '</h3>' +
        '<div class="mono" style="margin-bottom:6px">Fuel remaining <b>' + thou(c.fuelRem) + '</b> · required <b>' + thou(c.fuelReq) + '</b></div>' +
        '<div class="lines">' + c.times.map(function (t) { return '<div class="mono" style="font-size:12px">' + esc(t) + '</div>'; }).join('') + '</div>' +
        '<table class="kv" style="margin-top:8px">' + heads + body + '</table></div>';
    });
    o += '</div>';
  }
  v.innerHTML = o;
}

/* ======================= ALTERNATE ======================= */
function renderAlt(v) {
  var o = '';
  F.navlogs.slice(1).forEach(function (log) {
    o += '<div class="sec">' + esc(log.label) + ' (from destination – reference)</div>' + renderLog(log, true);
  });
  v.innerHTML = o;
  // read-only alternate rows need the dynamic cells blanked
  $$('.wp', v).forEach(function (r) { var e = $('[data-eta]', r); });
}

/* ======================= NOTES / RAW ======================= */
function renderNotes(v) {
  var o = '<div class="grid">';
  o += '<div class="card"><h3>Parse check</h3><table class="kv">' + F.checks.map(function (c) {
    return '<tr class="' + (c.ok ? 'ok-row' : 'bad-row') + '"><td>' + (c.ok ? '✓' : '⚠') + ' ' + esc(c.name) + '</td><td class="r">' + esc(c.detail) + '</td></tr>';
  }).join('') + '</table><p style="color:var(--muted);font-size:12.5px;margin:8px 0 0">These tie the parsed nav log back to totals printed elsewhere on the plan (fuel ladder, distance, time). If one fails, compare against the PDF before relying on this view.</p></div>';
  if (F.terrain && F.terrain.length) o += '<div class="card"><h3>Critical terrain scenario</h3><div class="lines">' + F.terrain.map(function (x) { return '<div class="mono" style="font-size:12.5px">' + esc(x) + '</div>'; }).join('') + '</div></div>';
  if (F.releaseRemarks && F.releaseRemarks.length) o += '<div class="card wide"><h3>Additional dispatcher release remarks</h3><pre class="raw">' + esc(F.releaseRemarks.join('\n')) + '</pre></div>';
  o += '<div class="card wide"><h3>Entries on this device</h3><div class="ctl" style="margin:0"><button class="btn" id="clearEntries">Clear all ATA / fuel / notes for this flight</button><button class="btn" id="delFlight">Remove this flight from the device</button></div></div>';
  o += '<div class="card wide"><h3>Extracted OFP text (for cross-checking)</h3><pre class="raw">' + esc((F.raw || []).join('\n')) + '</pre></div>';
  o += '</div>';
  v.innerHTML = o;
}

/* ======================= PDF loading ======================= */
function busy(msg) { try { window.dispatchEvent(new CustomEvent('navlogbusy', { detail: msg })); } catch (e) {} if (msg == null) { $('#busy').classList.add('hide'); return; } $('#busy').classList.remove('hide'); $('#busyMsg').textContent = msg; }
var libsP = null;
function loadScript(u) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = u; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + u + '. Open the app once while online.')); }; document.head.appendChild(s); }); }
function ensureLibs() {
  if (!libsP) libsP = loadScript('vendor/pdf.min.js').then(function () { return loadScript('navlog-parser.js'); }).then(function () {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  }).catch(function (e) { libsP = null; throw e; });
  return libsP;
}
async function loadPdf(file) {
  try {
    busy('Opening ' + file.name + '…');
    await ensureLibs();
    var raw = await file.arrayBuffer(); var rawCopy = raw.slice(0); var buf = new Uint8Array(raw);
    var doc = await window.pdfjsLib.getDocument({ data: buf }).promise;
    var pages = [], sawOFP = false, stoppedAt = 0;
    for (var i = 1; i <= doc.numPages; i++) {
      busy('Reading flight plan page ' + i + '…');
      var pg = await doc.getPage(i);
      var tc = await pg.getTextContent();
      pages.push(tc.items);
      var txt = tc.items.map(function (x) { return x.str; }).join(' ').replace(/\s+/g, ' ');
      if (/OPERATIONAL FLIGHTPLAN PG/.test(txt)) sawOFP = true;
      if (sawOFP && /END - OFP/.test(txt)) { stoppedAt = i; break; }   // everything after (winds, MEL/LOG docs, NOTAMs) is not used
    }
    busy('Building nav log…');
    var parsed = window.NavLogParser.parsePages(pages);
    if (!parsed.ok && stoppedAt && stoppedAt < doc.numPages) {   // safety net: if the short read failed, read the rest and try again
      for (var j = stoppedAt + 1; j <= doc.numPages; j++) { busy('Reading page ' + j + ' of ' + doc.numPages + '…'); var pg2 = await doc.getPage(j); pages.push((await pg2.getTextContent()).items); }
      parsed = window.NavLogParser.parsePages(pages);
    }
    if (!parsed.ok) throw new Error(parsed.error || 'Could not parse this flight plan.');
    parsed.navlogs.forEach(function (l, n) { l._n = n; });
    busy(null);
    var key0 = flightKey(parsed), sv = store.get('navlog:s:' + key0);
    var nPass = sv ? Object.keys(sv.pass || {}).filter(function (k) { return sv.pass[k]; }).length : 0;
    var hasE = sv && (nPass || Object.keys(sv.note || {}).length || Object.keys(sv.chk || {}).length || Object.keys(sv.txt || {}).length || sv.gateFuel);
    if (hasE) {
      var keep = await askKeep(parsed.header.callsign + ' ' + parsed.header.dep.icao + '\u2192' + parsed.header.arr.icao, nPass);
      if (!keep) { store.del('navlog:s:' + key0); }
    }
    TAB = 'nav';
    try { await pdfdb.put(flightKey(parsed), { buf: rawCopy, name: file.name, saved: Date.now() }); } catch (e3) {}
    setFlight(parsed, true);
  } catch (err) {
    busy(null);
    var msg = err && err.message ? err.message : String(err);
    if (/password/i.test(msg)) msg = 'This PDF is password-protected.';
    try { window.dispatchEvent(new CustomEvent('navlogerror', { detail: msg })); } catch (e2) {}
    if (F) { alert('Couldn’t read that file: ' + msg); } else showEmpty(msg);
  }
}
function openRecent(key) {
  var f = store.get('navlog:f:' + key);
  if (!f) { showEmpty('That flight is no longer stored on this device.'); return; }
  f.navlogs.forEach(function (l, n) { l._n = n; });
  TAB = 'nav'; setFlight(f, false);
}

/* ======================= events ======================= */
root.addEventListener('click', function (e) {
  var t = e.target.closest('[data-pass],[data-tap],[data-passcard],[data-undo],[data-lcol],[data-tab],[data-opt],[data-note],[data-recent],[data-copy],#btnOpen,#btnChoose,#btnView,#clearRecent,#btnTheme,#chkPill,#offNow,#offPlan,#jumpNext,#clearEntries,#delFlight');
  if (!t) return;
  if (t.dataset.pass != null) { togglePass(+t.dataset.pass); return; }
  if (t.dataset.tap != null) { var ti = +t.dataset.tap; if (!ST.pass[ti]) togglePass(ti); return; }
  if (t.dataset.passcard != null) { passCard(); return; }
  if (t.dataset.undo != null) { undoLast(); return; }
  if (t.dataset.lcol != null) { ST.logCol = !ST.logCol; saveState(); var lw = $('#lw'); if (lw) lw.classList.toggle('col', !!ST.logCol); return; }
  if (t.dataset.tab) { TAB = t.dataset.tab; renderTab(); host.scrollTo(0, 0); return; }
  if (t.dataset.opt) { ST[t.dataset.opt] = !ST[t.dataset.opt]; saveState(); t.classList.toggle('on', ST[t.dataset.opt]); applyFilters(); return; }
  if (t.dataset.note != null) {
    var i = +t.dataset.note, row = $('#w' + i), ex = $('.noterow', row);
    if (ex) { ex.remove(); return; }
    var d = document.createElement('div'); d.className = 'noterow';
    d.innerHTML = '<input type="text" placeholder="Note for ' + esc(W[i].ident) + '" value="' + esc((ST.note || {})[i] || '') + '">';
    row.appendChild(d); var inp = $('input', d); inp.focus();
    inp.addEventListener('input', function () { ST.note[i] = inp.value; saveState(); refreshDynamic(); });
    return;
  }
  if (t.dataset.recent) { openRecent(t.dataset.recent); return; }
  if (t.dataset.copy) { copyText(t.dataset.copy === 'route' ? F.atc.route : F.atc.field18, t); return; }
  switch (t.id) {
    case 'btnView': viewPdf(); break;
    case 'clearRecent': if (confirm('Clear all recent flights on this device? This removes their saved entries and PDFs.')) {
      (store.get('navlog:recent') || []).forEach(function (r) { store.del('navlog:f:' + r.key); store.del('navlog:s:' + r.key); });
      store.set('navlog:recent', []); pdfdb.clear().catch(function () {}); F = null; ST = null; KEY = null; showEmpty();
    } break;
    case 'btnOpen': case 'btnChoose': $('#file').value = ''; $('#file').click(); break;
    case 'btnTheme': var th = host.dataset.theme === 'light' ? 'dark' : 'light'; host.dataset.theme = th; t.innerHTML = th === 'light' ? '&#9790;' : '&#9728;'; store.set('navlog:theme', th); break;
    case 'chkPill': TAB = 'notes'; renderTab(); host.scrollTo(0, 0); break;
    case 'offNow': ST.off = nowZ(); saveState(); $('#offIn').value = ST.off; refreshDynamic(); break;
    case 'offPlan': ST.off = F.header.offZ; saveState(); $('#offIn').value = ST.off; refreshDynamic(); break;
    case 'jumpNext': if (ST.logCol) { ST.logCol = false; saveState(); var lw2 = $('#lw'); if (lw2) lw2.classList.remove('col'); } var nx = firstOpenIdx(); if (nx >= 0) { var r = $('#w' + nx); if (r) { var off = $('#top').offsetHeight + 60; host.scrollTo({ top: r.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - off - 60, behavior: 'smooth' }); } } break;
    case 'clearEntries': if (confirm('Clear all ATA, fuel, checklist ticks and notes for this flight?')) { var off2 = ST.off; ST = newState(); ST.off = off2; saveState(); renderTab(); } break;
    case 'delFlight': if (confirm('Remove this flight from this device?')) { pdfdb.del(KEY).catch(function () {}); store.del('navlog:f:' + KEY); store.del('navlog:s:' + KEY); store.set('navlog:recent', (store.get('navlog:recent') || []).filter(function (r) { return r.key !== KEY; })); F = null; ST = null; showEmpty(); } break;
  }
});
root.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'file') { if (t.files && t.files[0]) loadPdf(t.files[0]); return; }
  if (t.id === 'offIn') { var n = normHHMM(t.value); if (n) { ST.off = n; t.value = n; saveState(); refreshDynamic(); } else t.value = ST.off; return; }
  if (t.dataset.eta != null) {
    var ei = +t.dataset.eta, ev = t.value.trim();
    if (!ev) { if (ST.eta) delete ST.eta[ei]; }
    else { var en = normHHMM(ev); if (!en) { t.value = fmtZ(mflCalc().est[ei]).replace('Z', ''); return; } ST.eta = ST.eta || {}; ST.eta[ei] = en; }
    saveState(); refreshDynamic(); return;
  }
  if (t.dataset.ata != null) {
    var i = +t.dataset.ata, v = t.value.trim();
    if (!v) { for (var k = i; k < W.length; k++) delete ST.pass[k]; }
    else {
      var nv = normHHMM(v); if (!nv) { t.value = ST.pass[i] ? ST.pass[i].ata : ''; return; }
      if (!ST.pass[i]) for (var k2 = 0; k2 < i; k2++) if (!ST.pass[k2]) ST.pass[k2] = { ata: '', fuel: '', auto: true };
      ST.pass[i] = Object.assign({ fuel: '' }, ST.pass[i] || {}, { ata: nv, auto: false });
      if (i === 0) { ST.off = nv; var oi2 = $('#offIn'); if (oi2) oi2.value = nv; }
    }
    saveState(); applyFilters(); refreshDynamic(); return;
  }
  if (t.dataset.fuel != null) {
    var j = +t.dataset.fuel, fv = (function (x) { return x == null ? '' : String(x); })(fuelIn(t.value));
    if (fv === '') { if (ST.pass[j]) ST.pass[j].fuel = ''; }
    else {
      if (!ST.pass[j]) { for (var k3 = 0; k3 < j; k3++) if (!ST.pass[k3]) ST.pass[k3] = { ata: '', fuel: '', auto: true }; ST.pass[j] = { ata: nowZ(), fuel: '', auto: false }; }
      ST.pass[j].fuel = fv;
    }
    saveState(); applyFilters(); refreshDynamic(); return;
  }
  if (t.dataset.chk != null) { ST.chk[t.dataset.chk] = t.checked; saveState(); var lb = t.closest('label'); if (lb && lb.closest('.cl')) lb.classList.toggle('done', t.checked); return; }
});
root.addEventListener('input', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.txt != null) { ST.txt[t.dataset.txt] = t.value; saveState(); }
});
root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });

var drop = $('#drop');
['dragenter', 'dragover'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
root.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) loadPdf(f); });

setInterval(function () { var d = new Date(); $('#zulu').textContent = pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; }, 1000);
(function () { var d = new Date(); $('#zulu').textContent = pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + 'Z'; })();
window.addEventListener('resize', function () { host.style.setProperty('--hdrh', ($('#top').offsetHeight || 96) + 'px'); });

var th0 = store.get('navlog:theme'); if (th0) { host.dataset.theme = th0; }
// test / integration hook: window.NavLogApp.load(parsedJson)


/* ======================= keep / fresh dialog ======================= */
var kstyle = document.createElement('style');
kstyle.textContent = '#kd{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:20px}#kd[hidden]{display:none}#kd .kb{max-width:440px;width:100%;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px;color:var(--text);font:15px -apple-system,Helvetica,Arial,sans-serif}#kd h3{margin:0 0 8px;font-size:18px}#kd p{margin:0 0 16px;color:var(--muted);line-height:1.4}#kd .kr{display:flex;gap:10px;flex-wrap:wrap}#kd .kr .btn{flex:1;min-height:48px}';
root.appendChild(kstyle);
var kd = document.createElement('div'); kd.id = 'kd'; kd.hidden = true;
kd.innerHTML = '<div class="kb"><h3>This flight is already saved</h3><p id="kdt"></p><div class="kr"><button class="btn primary" id="kdk">Keep my entries</button><button class="btn" id="kdf">Start fresh</button></div></div>';
root.appendChild(kd);
function askKeep(title, nPass) {
  return new Promise(function (res) {
    $('#kdt').textContent = title + ' has entries on this device' + (nPass ? ' (' + nPass + ' waypoints marked passed)' : '') + '. Keep them, or clear them and start this plan fresh?';
    try { window.dispatchEvent(new CustomEvent('navlogask')); } catch (e) {}
    kd.hidden = false;
    function done(v) { kd.hidden = true; kd.removeEventListener('click', h); res(v); }
    function h(e) { var id = e.target && e.target.id; if (id === 'kdk') done(true); else if (id === 'kdf') done(false); }
    kd.addEventListener('click', h);
  });
}

/* ======================= stored PDF viewer ======================= */
var vstyle = document.createElement('style');
vstyle.textContent = '#pv{position:fixed;inset:0;z-index:9999;background:#05090e;display:flex;flex-direction:column}#pv[hidden]{display:none}#pv .pvh{flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px;background:#0d1928;border-bottom:2px solid #004b87;color:#e7eef6;font:700 14px -apple-system,Helvetica,Arial,sans-serif}#pv .pvh{padding-top:max(10px,env(safe-area-inset-top,0px));padding-left:max(14px,env(safe-area-inset-left,0px));padding-right:max(14px,env(safe-area-inset-right,0px))}#pv button{font:600 14px -apple-system,Helvetica,Arial,sans-serif;min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;border:1px solid #233245;background:#182534;color:#e7eef6;touch-action:manipulation;cursor:pointer}#pv button.primary{background:#4cc3ff;border-color:#4cc3ff;color:#04121c;font-weight:700}#pv .pvh span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#pv .pvb{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px;text-align:center}#pv .pvb{touch-action:pan-x pan-y;overscroll-behavior:contain;position:relative;text-align:left}#pv #pvw{transform-origin:0 0;width:max-content;min-width:100%}#pv canvas{max-width:none;background:#fff;margin:0;display:block}#pv .pvm{color:#8fa3b8;padding:30px;font:14px -apple-system,Helvetica,Arial,sans-serif}';
document.head.appendChild(vstyle);
var pv = document.createElement('div'); pv.id = 'pv'; pv.hidden = true;
pv.innerHTML = '<div class="pvh"><span id="pvt">PDF</span><button class="btn" id="pvm" aria-label="Zoom out">\u2212</button><button class="btn" id="pvz">Fit width</button><button class="btn" id="pvp" aria-label="Zoom in">+</button><button class="btn primary" id="pvc">Close</button></div><div class="pvb" id="pvb"></div>';
document.body.appendChild(pv);
var pvDoc = null, pvZoom = 1, pvToken = 0, pvIO = null, pvSlots = [], pvBase = 0, pvAsp = 1.294, pvVis = {}, pvTimer = 0, pvBusy = {};
var PV_MAX = 4, PV_MAXPX = 9e6;
function pvSize() { var w = Math.floor(pvBase * pvZoom); return { w: w, h: Math.floor(w * pvAsp), gap: Math.round(w * 0.025) }; }
function pvLayout() {
  var z = pvSize();
  pvSlots.forEach(function (d) {
    d.style.width = z.w + 'px'; d.style.height = z.h + 'px'; d.style.borderBottomWidth = z.gap + 'px';
    var c = d.firstChild; if (c) { c.style.width = z.w + 'px'; c.style.height = z.h + 'px'; }
  });
  pv.querySelector('#pvz').textContent = pvZoom === 1 ? 'Fit width' : Math.round(pvZoom * 100) + '%';
}
async function pvDraw(d) {
  var n = +d.dataset.pg, z = pvSize(), tok = pvToken;
  if (pvBusy[n] || (d.firstChild && +d.dataset.rw === z.w)) return;
  pvBusy[n] = 1;
  try {
    var pg = await pvDoc.getPage(n), vp0 = pg.getViewport({ scale: 1 });
    var dpr = Math.min(window.devicePixelRatio || 1, 2), q = Math.min(dpr, Math.sqrt(PV_MAXPX / (z.w * z.h)));
    var vp = pg.getViewport({ scale: (z.w / vp0.width) * q });
    var cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    if (tok !== pvToken || !pvVis[n]) return;
    var z2 = pvSize(); cv.style.cssText = 'width:' + z2.w + 'px;height:' + z2.h + 'px;display:block';
    d.replaceChildren(cv); d.dataset.rw = z.w;
  } catch (e) { } finally { pvBusy[n] = 0; }
  if (tok === pvToken && pvVis[n] && +d.dataset.rw !== pvSize().w) pvDraw(d);
}
function pvRedrawSoon() {
  clearTimeout(pvTimer);
  pvTimer = setTimeout(function () { pvSlots.forEach(function (d) { if (pvVis[+d.dataset.pg]) pvDraw(d); }); }, 140);
}
function setZoom(z, fx, fy) {
  var body = pv.querySelector('#pvb'), nz = Math.max(1, Math.min(PV_MAX, Math.round(z * 100) / 100));
  if (nz === pvZoom || !pvDoc) { var w0 = pv.querySelector('#pvw'); if (w0) w0.style.transform = ''; return; }
  var wrap = pv.querySelector('#pvw'); if (fx == null) { fx = body.clientWidth / 2; fy = body.clientHeight / 2; }
  var r = nz / pvZoom, cx = body.scrollLeft + fx - wrap.offsetLeft, cy = body.scrollTop + fy - wrap.offsetTop;
  pvZoom = nz; wrap.style.transform = ''; pvLayout();
  body.scrollLeft = cx * r + wrap.offsetLeft - fx; body.scrollTop = cy * r + wrap.offsetTop - fy;
  pvRedrawSoon();
}
(function () {
  var d0 = 0, z0 = 1, sc = 1, on = false, cx = 0, cy = 0, f2x = 0, f2y = 0, lastTap = 0, lx = 0, ly = 0;
  function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
  var body = pv.querySelector('#pvb');
  function focal(e) { var rc = body.getBoundingClientRect(); return [(e.touches[0].clientX + e.touches[1].clientX) / 2 - rc.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - rc.top]; }
  body.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2 && pvDoc) {
      var w = pv.querySelector('#pvw'); if (!w) return;
      on = true; d0 = dist(e.touches); z0 = pvZoom; sc = 1;
      var f = focal(e); f2x = f[0]; f2y = f[1];
      cx = body.scrollLeft + f2x - w.offsetLeft; cy = body.scrollTop + f2y - w.offsetTop;
      w.style.transformOrigin = '0 0'; w.style.willChange = 'transform';
    }
  }, { passive: true });
  body.addEventListener('touchmove', function (e) {
    if (!on || e.touches.length !== 2) return;
    e.preventDefault();
    var w = pv.querySelector('#pvw'); if (!w) return;
    sc = Math.max(1 / z0, Math.min(PV_MAX / z0, dist(e.touches) / d0));
    var f = focal(e); f2x = f[0]; f2y = f[1];
    var tx = f2x + body.scrollLeft - w.offsetLeft - sc * cx, ty = f2y + body.scrollTop - w.offsetTop - sc * cy;
    w.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
  }, { passive: false });
  function end(e) {
    if (on) {
      if (e.touches.length >= 2) return;
      on = false; var w = pv.querySelector('#pvw'); if (!w) return;
      var nz = Math.max(1, Math.min(PV_MAX, Math.round(z0 * sc * 100) / 100));
      w.style.transform = ''; w.style.willChange = '';
      if (Math.abs(nz - pvZoom) < 0.01) return;
      var r = nz / pvZoom; pvZoom = nz; pvLayout();
      body.scrollLeft = cx * r + w.offsetLeft - f2x; body.scrollTop = cy * r + w.offsetTop - f2y;
      pvRedrawSoon(); return;
    }
    if (e.type === 'touchend' && e.changedTouches.length === 1 && e.touches.length === 0 && pvDoc) {
      var t = e.changedTouches[0], now = Date.now(), near = Math.abs(t.clientX - lx) + Math.abs(t.clientY - ly) < 30;
      if (now - lastTap < 320 && near) {
        var rc = body.getBoundingClientRect(); lastTap = 0;
        if (pvZoom > 1.05) setZoom(1, t.clientX - rc.left, t.clientY - rc.top); else setZoom(2.5, t.clientX - rc.left, t.clientY - rc.top);
      } else { lastTap = now; lx = t.clientX; ly = t.clientY; }
    }
  }
  body.addEventListener('touchend', end, { passive: true });
  body.addEventListener('touchcancel', end, { passive: true });
})();
async function pvRender() {
  var tok = ++pvToken, body = pv.querySelector('#pvb'); body.innerHTML = '<div id="pvw"></div>'; var wrap = body.firstChild;
  if (pvIO) { pvIO.disconnect(); pvIO = null; }
  pvVis = {}; pvBusy = {}; pvSlots = [];
  pvBase = body.clientWidth - 20;
  var p1 = await pvDoc.getPage(1), v1 = p1.getViewport({ scale: 1 }); pvAsp = v1.height / v1.width;
  if (tok !== pvToken) return;
  for (var i = 1; i <= pvDoc.numPages; i++) {
    var d = document.createElement('div'); d.dataset.pg = i;
    d.style.cssText = 'margin:0;background:#fff;position:relative;box-sizing:content-box;border-bottom:0 solid #05090e';
    wrap.appendChild(d); pvSlots.push(d);
  }
  pvLayout();
  pvIO = new IntersectionObserver(function (es) {
    es.forEach(function (en) {
      var n = +en.target.dataset.pg;
      if (en.isIntersecting) { pvVis[n] = 1; pvDraw(en.target); }
      else { pvVis[n] = 0; if (en.target.firstChild && !pvBusy[n]) { var c = en.target.firstChild; c.width = c.height = 1; en.target.removeChild(c); delete en.target.dataset.rw; } }
    });
  }, { root: body, rootMargin: '500px 0px' });
  pvSlots.forEach(function (d) { pvIO.observe(d); });
}
function pdfKey() { if (KEY) return KEY; var rec = store.get('navlog:recent') || []; return rec.length ? rec[0].key : null; }   // the open flight, else the last saved one
async function viewPdf() {
  var rec = null, pk = pdfKey();
  try { rec = pk ? await pdfdb.get(pk) : null; } catch (e) {}
  pv.hidden = false; var body = pv.querySelector('#pvb');
  if (!rec) { pv.querySelector('#pvt').textContent = 'PDF'; body.innerHTML = '<div class="pvm">The saved PDF is no longer on this device. Load it again on the Preflight tab.</div>'; return; }
  pv.querySelector('#pvt').textContent = rec.name || 'Flight plan';
  body.innerHTML = '<div class="pvm">Opening…</div>';
  try {
    await ensureLibs(); pvZoom = 1;
    pvDoc = await window.pdfjsLib.getDocument({ data: new Uint8Array(rec.buf.slice(0)) }).promise;
    await pvRender();
  } catch (e) { body.innerHTML = '<div class="pvm">Could not open the saved PDF: ' + esc(e && e.message || e) + '</div>'; }
}
pv.addEventListener('click', function (e) {
  var id = e.target && e.target.id;
  if (id === 'pvc') { window.dispatchEvent(new Event('navlogpdfclosed')); pv.hidden = true; pvToken++; if (pvIO) { pvIO.disconnect(); pvIO = null; } pvDoc = null; pv.querySelector('#pvb').innerHTML = ''; }
  else if (id === 'pvz') { if (!pvDoc) return; setZoom(1); }
  else if (id === 'pvp') { if (!pvDoc) return; setZoom(pvZoom * 1.4); }
  else if (id === 'pvm') { if (!pvDoc) return; setZoom(pvZoom / 1.4); }
});
function updView() {
  var b = $('#btnView'); if (!b) return;
  if (!KEY) { b.hidden = true; return; }
  var k = KEY; pdfdb.get(k).then(function (r) { if (k === KEY) b.hidden = !r; }).catch(function () { b.hidden = true; });
}
var preRoot = null;
api.mountPre = function (host) {
  if (preRoot) return;
  preRoot = host.attachShadow({ mode: 'open' });
  preRoot.innerHTML = '<style>' + CSS + '.pre .pi td.v{font-family:var(--mono);font-size:19px;font-weight:600;white-space:nowrap}.pre .pi td.t{text-align:right}.pre .pi .tg{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.05em;padding:2px 7px;border-radius:5px;border:1px solid currentColor;white-space:nowrap}.pre .pi .tg.up{color:var(--good)}.pre .pi .tg.man{color:var(--warn)}.pre .actype{font-family:var(--mono);font-size:13px;font-weight:600;color:var(--muted);margin-left:8px}.pre .card>h3.fold{cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin:-12px -14px 6px;padding:14px;min-height:48px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}.pre .card>h3.fold:active{background:rgba(43,140,255,.12)}.pre .card.col>h3.fold{margin-bottom:-12px}.pre .card>h3.fold:after{content:"\\25BE";color:var(--muted)}.pre .card.col>h3.fold:after{content:"\\25B8"}.pre .card.col>:not(h3.fold){display:none}.pre .src{font-size:12px;color:var(--muted);margin:0 2px 8px}.pre .grid{align-items:start}.pre .jump{display:flex;gap:8px;flex-wrap:nowrap;overflow-x:auto;margin:0 0 10px;position:sticky;top:0;z-index:5;background:var(--bg);padding:4px 0 6px;-webkit-overflow-scrolling:touch}\n.pre .jump button{flex:none}.pre .jump button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:600 14px inherit;touch-action:manipulation}.pre .jump button:active{background:rgba(43,140,255,.2)}</style><div class="nl pre" style="height:auto;overflow:visible"></div>';
  function piSave() {
    if (!piCtx || !preRoot) return;
    var v = {}, ed = false;
    PI_F.forEach(function (f) {
      var i = preRoot.querySelector('[data-pi="' + f + '"]'), u = preRoot.querySelector('[data-piundo="' + f + '"]'); if (!i) return;
      v[f] = i.value.trim(); var e = v[f] !== piCtx.ofp[f]; if (e) ed = true;
      i.classList.toggle('ed', e); if (u) u.classList.toggle('show', e);
    });
    if (ed) store.set('navlog:pinit', { k: piCtx.k, v: v }); else store.del('navlog:pinit');
  }
  preRoot.addEventListener('input', function (e) { if (e.target.dataset && e.target.dataset.pi) piSave(); });
  preRoot.addEventListener('click', function (e) {
    var pu = e.target.closest && e.target.closest('[data-piundo]');
    if (pu && piCtx) { var pi = preRoot.querySelector('[data-pi="' + pu.dataset.piundo + '"]'); if (pi) pi.value = piCtx.ofp[pu.dataset.piundo]; piSave(); return; }
    var ub = e.target.closest && e.target.closest('[data-undo],[data-rsvreset]');
    if (ub && rsvCtx) {
      var ks = ub.dataset.undo ? [ub.dataset.undo] : ['farLb', 'farMin', 'target', 'altLb', 'extra'];
      ks.forEach(function (k) { var i = preRoot.querySelector('[data-rsv="' + k + '"]'); if (i) i.value = rsvCtx.ofp[k]; });
      rsvRecalc(); return;
    }
    var jb = e.target.closest && e.target.closest('[data-jump]');
    if (jb) {
      var jc = preRoot.querySelector('[data-card="' + jb.dataset.jump + '"]');
      if (jc) { var jm = store.get('navlog:prefold') || {}; jc.classList.remove('col'); jm[jb.dataset.jump] = 0; store.set('navlog:prefold', jm); jc.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      return;
    }
    var h = e.target.closest && e.target.closest('h3.fold'); if (!h) return;
    var c = h.parentNode, k = c.dataset.card, m = store.get('navlog:prefold') || {};
    c.classList.toggle('col'); m[k] = c.classList.contains('col') ? 1 : 0; store.set('navlog:prefold', m);
  });
  renderPre();
};
var ladRoot = null;
api.mountLadder = function (host) {
  if (ladRoot) return;
  ladRoot = host.attachShadow({ mode: 'open' });
  ladRoot.innerHTML = '<style>' + CSS + '</style><div class="nl pre" style="height:auto;overflow:visible"></div>';
  renderLadder();
};
function renderLadder() {
  if (!ladRoot) return;
  var box = ladRoot.querySelector('.pre'); if (!box) return;
  var G = F;
  if (!G) {
    var rec = store.get('navlog:recent') || [];
    G = rec.length ? store.get('navlog:f:' + rec[0].key) : null;
  }
  if (!G) {
    var blank = ['INTENDED DEST', 'FAR', 'ACF90', 'ALTN', 'MIN T/O', 'EXTRA', 'PLAN T/O', 'TAXI', 'PLAN GATE', 'REMF'];
    var key = { 'MIN T/O': 1, 'PLAN T/O': 1, 'PLAN GATE': 1, 'REMF': 1 };
    box.innerHTML = '<div class="card"><h3>Fuel ladder</h3><table class="kv fuelbig"><tr><th>Item</th><th class="r">Time</th><th class="r">Fuel</th></tr>' +
      blank.map(function (l) { return '<tr class="' + (key[l] ? 'hl' : '') + '"><td>' + l + '</td><td class="r">--:--</td><td class="r">---</td></tr>'; }).join('') +
      '</table><div style="font-size:12px;color:var(--muted);margin-top:8px">Load the flight plan PDF on the Preflight tab.</div></div>';
    return;
  }
  var P = fuelParts(G);
  box.innerHTML = '<div class="card"><h3>' + P.ladderTitle + '</h3>' + P.ladder + '</div>' + (P.rd ? '<div class="card" style="margin-top:12px"><h3>' + P.rdTitle + '</h3>' + P.rd + '</div>' : '');
}
function renderPre() {
  try { renderLadder(); } catch (eL) {}
  if (!preRoot) return;
  var box = preRoot.querySelector('.pre'); if (!box) return;
  var G = F, stale = false;
  if (!G) {   // no flight open: keep showing the last saved one so the cards survive a reload
    var rec = store.get('navlog:recent') || [];
    G = rec.length ? store.get('navlog:f:' + rec[0].key) : null; stale = !!G;
  }
  if (!G) { box.innerHTML = ''; return; }
  var fold = store.get('navlog:prefold') || {}, C = {};
  function card(k, inner) { var col = fold[k] == null ? (k !== 'flight' && k !== 'pinit' && k !== 'rsv') : fold[k]; return '<div class="card' + (col ? ' col' : '') + '" data-card="' + k + '">' + inner + '</div>'; }
  function lines(arr, mono) { return arr.length ? arr.map(function (x) { return '<div' + (mono ? ' class="mono" style="font-size:12.5px"' : '') + '>' + esc(x) + '</div>'; }).join('') : '<div style="color:var(--muted)">None parsed \u2013 check the OFP</div>'; }
  var h = G.header, rt = G.routing, fm = G.fms, wt = fm.weights, a = G.atc, o = (stale ? '<div class="src">Last loaded flight ' + esc(h.callsign) + ' ' + esc(h.dateLocal) + '. Load a new PDF here to replace it.</div>' : '') + '<div class="jump">' + [['flight', 'Flight'], ['route', 'Routing'], ['pinit', 'Perf Init'], ['fuel', 'Fuel'], ['perf', 'Takeoff/Landing'], ['disp', 'Dispatch']].map(function (j) { return '<button data-jump="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div><div class="grid">';
  var remL = (h.remarks || []).concat(G.remarksContinued || []), melL = h.mel || [], sysL = h.systemInfo || [], basL = h.basis || [];
  C.flight = card('flight', '<h3 class="fold" role="button" tabindex="0">Flight</h3><div class="big2">' + esc(h.callsign) + ' <span style="font-size:15px;color:var(--muted)">' + esc(h.dateLocal) + '</span></div>' +
    '<div style="font-size:12px;color:var(--muted);margin:2px 0 4px;letter-spacing:.04em;text-transform:uppercase">Planned times (Z)</div>' +
    '<table class="kv"><tr><td class="k">OUT ' + esc(h.dep.icao) + '</td><td class="r mono">' + esc(h.outZ) + 'Z</td></tr>' +
    '<tr><td class="k">OFF</td><td class="r mono">' + esc(h.offZ) + 'Z</td></tr>' +
    '<tr><td class="k">ON ' + esc(h.arr.icao) + '</td><td class="r mono">' + esc(h.onZ) + 'Z</td></tr>' +
    '<tr><td class="k">IN</td><td class="r mono">' + esc(h.inZ) + 'Z</td></tr>' +
    (h.ete ? tr('Time enroute', esc(h.ete.replace(/^0/, '')), 'mono') : '') +
    (h.onTimeDelta ? tr('Arrival vs schedule', esc(h.onTimeDelta.replace(/^0/, '')) + (h.onTimeFlag === 'E' ? ' early' : ' late'), 'mono') : '') +
    tr('Variant', esc(h.variant || '\u2013'), 'mono') + tr('Routing', esc(h.routing || '\u2013'), 'mono') + tr('Release', esc(h.release || '\u2013'), 'mono') +
    tr('Aircraft', esc(h.type) + ' · ' + esc(h.tail) + ' · nose ' + esc(h.nose), 'mono') + '</table>');
  C.disp = card('disp', '<h3 class="fold" role="button" tabindex="0">Dispatch</h3><table class="kv">' +
    tr('Released', esc(h.releasedRules || '') + ' to ' + esc(h.releasedTo || ''), 'mono') +
    tr('Dispatcher', esc(h.dispatcher || '') + ' · ' + esc(h.dispatchSector || '')) +
    tr('Phone', h.dispatcherPhone ? '<a style="color:var(--accent)" href="tel:' + esc(h.dispatcherPhone) + '">' + esc(h.dispatcherPhone) + '</a>' : '', 'mono') + '</table>' +
    '<h3 style="margin-top:12px">Release basis' + '</h3><div class="lines">' + lines(basL) + '</div>');
  C.mel = card('mel', '<h3 class="fold" role="button" tabindex="0">MEL / placard info' + '</h3><div class="lines">' + lines(melL) + '</div>');
  C.rem = card('rem', '<h3 class="fold" role="button" tabindex="0">Dispatcher remarks' + '</h3><div class="lines">' + lines(remL) + '</div>');
  C.sys = card('sys', '<h3 class="fold" role="button" tabindex="0">System info' + '</h3><div class="lines">' + lines(sysL, true) + '</div>');
  var vp = '<span class="chip">Init <b>' + esc((rt.initialLevel || '').replace('F', 'FL')) + '</b></span>' + (rt.vertical || []).map(function (x) { return '<span class="chip">' + esc(x.fix) + ' → <b>' + esc(x.level.replace('F', 'FL')) + '</b></span>'; }).join('');
  // PERF INIT / PERF DATA: values read from the OFP, each tagged with how it reaches the FMC.
  (function () {
    var rsv = rsvEntry(G), df = rt.perf ? String(rt.perf) : '', k = rsvKey(G), st = store.get('navlog:pinit');
    var ofp = { zfw: wt && wt.ZFW && wt.ZFW.planned ? (wt.ZFW.planned / 1000).toFixed(1) : '', crz: fm.cruiseFL ? 'FL' + fm.cruiseFL : '', ci: rt.ci != null && rt.ci !== '' ? String(rt.ci) : '', rsv: rsv == null ? '' : String(rsv), df: df };
    piCtx = { ofp: ofp, k: k };
    var cur = {}; PI_F.forEach(function (f) { cur[f] = ofp[f]; });
    if (st && st.k === k && st.v) PI_F.forEach(function (f) { if (typeof st.v[f] === 'string') cur[f] = st.v[f]; });
    function pr(f, l, note) {
      var ed = cur[f] !== ofp[f];
      return '<tr><td>' + l + (note ? '<div class="rn2">' + esc(note) + '</div>' : '') + '</td><td class="v"><input type="text" inputmode="' + (f === 'zfw' || f === 'rsv' ? 'decimal' : f === 'ci' ? 'numeric' : 'text') + '" data-pi="' + f + '" value="' + esc(cur[f]) + '" placeholder="---" class="' + (ed ? 'ed' : '') + '"></td><td class="t"><button class="undo' + (ed ? ' show' : '') + '" data-piundo="' + f + '" aria-label="Reset to OFP value">\u21ba</button></td></tr>';
    }
    C.pinit = card('pinit', '<h3 class="fold" role="button" tabindex="0"><span>PERF INIT / PERF DATA<span class="actype">' + esc(h.type || '') + '</span></span></h3><table class="kv pi">' +
      pr('zfw', 'ZFW (k lb)', 'Routing & profile \u203a Weights') + pr('crz', 'CRZ ALT', 'Routing & profile \u203a Cruise') + pr('ci', 'COST INDEX', 'Routing & profile \u203a Cost index') + pr('rsv', 'RESERVES (k lb)', 'Fuel ladder: ' + rsvNote(G)) + pr('df', 'DRAG / FF', 'Routing & profile \u203a Perf factor') + '</table>');
  })();
  function hlr(t) { return t.replace('<tr>', '<tr class="used">').replace('</td>', ' <span class="tg2">IN PERF INIT</span></td>'); }
  C.route = card('route', '<h3 class="fold" role="button" tabindex="0">Routing &amp; profile</h3>' + (a && a.route ? '<h3 style="margin-top:2px">Filed flight plan</h3><div class="route">' + esc(a.route) + '</div>' : '') +
    '<table class="kv" style="margin-top:8px">' + tr('Distance', esc(rt.dist) + ' NM', 'mono') +
    tr('Avg wind comp', (rt.windCompLabel ? (rt.windCompLabel[0] === 'H' ? 'Headwind ' : 'Tailwind ') + esc(rt.windCompLabel.slice(1)) + ' kt' : ''), 'mono') +
    hlr(tr('Perf factor (' + esc(rt.perfLabel || '') + ')', esc(rt.perf || ''), 'mono')) +
    tr('FECO', esc(rt.feco || ''), 'mono') +
    hlr(tr('Cost index', rt.ci ? esc(rt.ci) + ' \u00b7 ' + esc(rt.ciMode || '') : '', 'mono')) +
    hlr(tr('Cruise \u00b7 SAT \u00b7 ISA dev \u00b7 TROP', (fm.cruiseFL ? 'FL' + fm.cruiseFL : '') + ' \u00b7 ' + esc(satTxt(fm.sat || '')) + '\u00b0C \u00b7 ' + esc(fm.isaDev || '') + ' \u00b7 FL' + (fm.trop || ''), 'mono')) +
    tr('Top of climb', esc(fm.toc || ''), 'mono') +
    tr('Ref point', esc(fm.refPoint || ''), 'mono') + '</table>' +
    '<h3 style="margin-top:12px">Weights (k lb)</h3><table class="kv"><tr><th></th><th class="r">Planned</th><th class="r">Max / limit</th></tr>' + hlr(wrow('ZFW', wt.ZFW)) + wrow('TOW', wt.TOW) + wrow('LW', wt.LW) + '</table>' +
    '<h3 style="margin-top:12px">Vertical profile</h3><div class="chips">' + vp + '</div>');
  function wrow(k, w) { return w ? '<tr><td class="k">' + k + '</td><td class="r">' + thou(w.planned) + '</td><td class="r">' + thou(w.max) + ' <span class="flag" title="' + esc(LIMIT[w.limit] || '') + '">' + esc(w.limit) + '</span></td></tr>' : ''; }
  C.perf = card('perf', '<h3 class="fold" role="button" tabindex="0">Takeoff &amp; landing performance</h3>' + perfCompare(fm.tow, fm.lw, h.dep.icao, h.arr.icao));
  try {
    var FP_ = G.ladder && G.ladder.length ? fuelParts(G) : null;
    if (FP_) {
      C.fuel = card('fuel', '<h3 class="fold" role="button" tabindex="0">' + FP_.ladderTitle + '</h3>' + FP_.ladder);
      if (FP_.rd) C.rd = card('rd', '<h3 class="fold" role="button" tabindex="0">' + FP_.rdTitle + '</h3>' + FP_.rd);
    }
  } catch (e) {}
  ['flight', 'route', 'pinit', 'fuel', 'rd', 'perf', 'disp', 'mel', 'rem', 'sys'].forEach(function (k) { if (C[k]) o += C[k]; });
  o += '</div>';
  box.innerHTML = o; try { rsvRecalc(); } catch (eR) {}
}
api.viewPdf = viewPdf;
api.hasPdf = function () { var k = pdfKey(); return k ? pdfdb.get(k).then(function (r) { return !!r; }).catch(function () { return false; }) : Promise.resolve(false); };
api.reset = function () {
  pdfdb.clear().catch(function () {});
  if (KEY) { store.del('navlog:f:' + KEY); store.del('navlog:s:' + KEY); store.set('navlog:recent', (store.get('navlog:recent') || []).filter(function (r) { return r.key !== KEY; })); }
  F = null; ST = null; KEY = null; showEmpty();
};
api.load = function (p) { p.navlogs.forEach(function (l, n) { l._n = n; }); TAB = 'nav'; setFlight(p, false); };
api.loadFile = loadPdf;
showEmpty();
};
window.NavLog = api;
})();
