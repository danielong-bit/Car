import {financeSettings} from './inventory-domain.mjs';
import {loanSchedule,roadTax} from './finance-engine.mjs';
import {escapeHtml as esc,translator} from './vehicle-tools.mjs';
import {appendAttributionToMessage} from './visitor-stats.mjs';

export const JPJ_SOURCE='https://www.jpj.gov.my/wp-content/uploads/2022/11/Garis-Panduan-Pengiraan-LKM-Bajet-20092.pdf';

function inferEngineCc(v){
 if(Number.isFinite(Number(v?.engineCc))&&Number(v.engineCc)>0)return Math.round(Number(v.engineCc));
 const raw=String(v?.engine||'');
 const ccMatch=raw.match(/(\d[\d,]{2,4})\s*cc/i);
 if(ccMatch)return Number(ccMatch[1].replace(/,/g,''));
 return '';
}

export function lkmBandSummary(cc,code){
 const annual=roadTax(cc,code);
 const saloon=code==='AB'||code==='AC',company=code==='AC';
 if(cc<=1600){
  return {annual,sixMonth:annual*0.5,isFlatBand:true,baseFee:annual,progressiveRate:0,excessCc:0,threshold:cc};
 }
 const bands=saloon
  ?(company?[[1800,400,.8,1600],[2000,560,1,1800],[2500,760,3,2000],[3000,2260,7.5,2500],[10000,6010,13.5,3000]]:[[1800,200,.4,1600],[2000,280,.5,1800],[2500,380,1,2000],[3000,880,2.5,2500],[10000,2130,4.5,3000]])
  :[[1800,300,.3,1600],[2000,360,.4,1800],[2500,440,.8,2000],[3000,840,1.6,2500],[10000,1640,1.6,3000]];
 const [,baseFee,progressiveRate,threshold]=bands.find(([max])=>cc<=max);
 return {annual,sixMonth:annual*0.5,isFlatBand:false,baseFee,progressiveRate,excessCc:cc-threshold,threshold};
}

function setRangeProgress(rangeEl){
 if(!rangeEl)return;
 const min=Number(rangeEl.min||0),max=Number(rangeEl.max||100),val=Number(rangeEl.value||0);
 const pct=max>min?Math.min(100,Math.max(0,((val-min)/(max-min))*100)):0;
 rangeEl.style.setProperty('--slider-pct',`${pct.toFixed(1)}%`);
}

export function renderBuyingTools(host,doc={},lang='en'){
 if(!host)return;
 const f=financeSettings(doc.finance);
 const tr=translator(lang);
 const money=n=>'RM '+Number(n).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
 const wholeMoney=n=>'RM '+Math.round(Number(n)).toLocaleString('en-MY');
 const phone=String(doc.profile?.phone||'60125686528').replace(/\D/g,'')||'60125686528';
 const base=(typeof window!=='undefined'&&window.SITE_BASE)||'/';
 const cars=(doc.vehicles||[]).filter(v=>['available','reserved'].includes(v.status)&&Number(v.priceRm)>0);
 const requestedId=new URLSearchParams(location.search).get('vehicle')||'';
 const presetCar=cars.find(v=>v.id===requestedId||v.stockId===requestedId)||null;
 const initialPrice=presetCar?.priceRm??200000;
 const initialCc=presetCar?inferEngineCc(presetCar):'';
 const waWithAttr=msg=>`https://wa.me/${esc(phone)}?text=${encodeURIComponent(appendAttributionToMessage(msg))}`;

 host.innerHTML=`<p class="eyebrow">${tr('PLAN YOUR PURCHASE','规划购车预算','RANCANG PEMBELIAN')}</p>
 <h1>${tr('Loan & road tax','月供与路税','Pinjaman & cukai jalan')}</h1>
 <p class="tools-lead">${tr('Estimate your monthly payment and annual road tax.','估算月供和年度路税。','Anggarkan ansuran bulanan dan cukai jalan tahunan.')}</p>
 <div class="tools-grid chrono-tools-grid">
  <section class="tool-panel chrono-panel" id="loanTool">
   <div class="tool-panel-head">
    <div>
     <span class="chrono-kicker">SPORT CHRONO · MYR</span>
     <h2>${tr('Monthly payment','月供估算','Ansuran bulanan')}</h2>
    </div>
    <span class="tool-panel-badge">${tr('Malaysian Hire-Purchase','马来西亚车贷测算','Sewa Beli Malaysia')}</span>
   </div>

   <div class="chrono-dial-card" aria-label="${tr('Live payment gauge','实时月供仪表盘','Meter ansuran langsung')}">
    <div class="chrono-dial-gauge" aria-hidden="true">
     <svg class="chrono-dial-svg" viewBox="0 0 120 120">
      <circle class="chrono-dial-track" cx="60" cy="60" r="50" fill="none" stroke-width="8"/>
      <circle class="chrono-dial-arc is-principal" id="chronoPrincipalArc" cx="60" cy="60" r="50" fill="none" stroke-width="8" stroke-dasharray="314.16" stroke-dashoffset="100"/>
      <circle class="chrono-dial-arc is-interest" id="chronoInterestArc" cx="60" cy="60" r="50" fill="none" stroke-width="8" stroke-dasharray="314.16" stroke-dashoffset="260"/>
     </svg>
     <div class="chrono-dial-center">
      <small>${tr('EST. MONTHLY','预计月供','BULANAN')}</small>
      <span id="chronoTenureBadge">${f.tenure} ${tr('YRS','年','THN')}</span>
     </div>
    </div>
    <div class="chrono-dial-readout">
     <output class="tools-result chrono-monthly-output" id="buyingMonthly" aria-live="polite"></output>
     <div class="chrono-dial-sub" id="chronoDialSub"></div>
    </div>
   </div>

   <form id="buyingLoan" class="chrono-form" novalidate>
    <div class="tools-car-picker">
     <label for="buyingCarPreset">${tr('Choose a car or enter your own price','选择库存车，或自行输入车价','Pilih kereta atau masukkan harga sendiri')}
      <select id="buyingCarPreset">
       <option value="">${tr('Custom price — enter below','自定车价 — 在下方输入','Harga sendiri — masukkan di bawah')}</option>
       ${cars.map(v=>`<option value="${esc(v.id)}" ${presetCar?.id===v.id?'selected':''}>${esc([v.year,v.make,v.model,v.variant].filter(Boolean).join(' '))} · ${esc(v.stockId||'')} — RM ${Number(v.priceRm).toLocaleString('en-MY')}${v.status==='reserved'?' · '+tr('Booked','已预订','Ditempah'):''}</option>`).join('')}
      </select>
     </label>
     <a class="tool-car-link" id="buyingPresetLink" href="${presetCar?`${base}vehicle/${encodeURIComponent(presetCar.id)}/`:`${base}#showroom`}">${presetCar?tr('View selected car →','查看该车辆 →','Lihat kereta dipilih →'):tr('Browse showroom →','浏览现车 →','Lihat showroom →')}</a>
    </div>

    <div class="chrono-field">
     <div class="chrono-field-head">
      <label for="buyingPriceInput">${tr('Vehicle price (RM)','车价（RM）','Harga kereta (RM)')}</label>
      <div class="chrono-input-pill"><span aria-hidden="true">RM</span><input id="buyingPriceInput" name="price" type="number" min="0" max="10000000" step="0.01" value="${initialPrice}" required></div>
     </div>
     <div class="chrono-slider-wrap">
      <input class="chrono-slider" type="range" min="50000" max="1000000" step="1000" value="${Math.min(1000000,Math.max(50000,initialPrice))}" data-sync-range="price" aria-label="${tr('Vehicle price slider','车价滑块','Peluncur harga kereta')}">
     </div>
    </div>

    <div class="chrono-field">
     <div class="chrono-field-head">
      <label for="buyingDownInput">${tr('Down payment (%)','首付（%）','Deposit (%)')}</label>
      <div class="chrono-input-pill"><input id="buyingDownInput" name="down" type="number" min="0" max="100" step="1" value="${f.downPayment}" required><span aria-hidden="true">%</span></div>
     </div>
     <div class="chrono-slider-wrap">
      <input class="chrono-slider" type="range" min="0" max="90" step="1" value="${Math.min(90,Math.max(0,f.downPayment))}" data-sync-range="down" aria-label="${tr('Down payment percentage slider','首付比例滑块','Peluncur peratusan deposit')}">
     </div>
     <div class="tool-quick-chips is-compact" role="group" aria-label="${tr('Quick deposit percentage','快捷首付比例','Peratusan deposit pantas')}">
      ${[10,15,20,30].map(pct=>`<button type="button" class="tool-chip" data-quick-down="${pct}">${pct}% ${tr('Down','首付','Deposit')}</button>`).join('')}
     </div>
    </div>

    <div class="chrono-field">
     <div class="chrono-field-head">
      <label for="buyingYearsInput">${tr('Tenure (years)','贷款年限（年）','Tempoh (tahun)')}</label>
      <div class="chrono-input-pill"><input id="buyingYearsInput" name="years" type="number" min="1" max="9" step="1" inputmode="numeric" value="${f.tenure}" required><span aria-hidden="true">${tr('yrs','年','thn')}</span></div>
     </div>
     <div class="chrono-slider-wrap">
      <input class="chrono-slider" type="range" min="1" max="9" step="1" value="${f.tenure}" data-sync-range="years" aria-label="${tr('Loan tenure years slider','贷款年限滑块','Peluncur tempoh pinjaman')}">
     </div>
     <div class="tool-quick-chips is-compact" role="group" aria-label="${tr('Quick loan tenure','快捷年限','Tempoh pinjaman pantas')}">
      ${[5,7,9].map(yr=>`<button type="button" class="tool-chip" data-quick-years="${yr}">${yr} ${tr('yrs','年','thn')}</button>`).join('')}
     </div>
    </div>

    <div class="chrono-field">
     <div class="chrono-field-head">
      <label for="buyingRateInput">${tr('Annual rate (%)','年利率（%）','Kadar tahunan (%)')}</label>
      <div class="chrono-input-pill"><input id="buyingRateInput" name="rate" type="number" min="0" max="30" step=".01" value="${f.rate}" required><span aria-hidden="true">%</span></div>
     </div>
     <div class="chrono-slider-wrap">
      <input class="chrono-slider" type="range" min="1.5" max="10" step="0.05" value="${Math.min(10,Math.max(1.5,f.rate))}" data-sync-range="rate" aria-label="${tr('Annual interest rate slider','年利率滑块','Peluncur kadar faedah tahunan')}">
     </div>
    </div>

    <label class="chrono-select-field">${tr('Calculation method','计算方法','Kaedah pengiraan')}
     <select name="method">
      <option value="flat" ${f.method==='flat'?'selected':''}>${tr('Flat rate (comparison only)','平息（对比参考）','Kadar rata (perbandingan sahaja)')}</option>
      <option value="reducing" ${f.method!=='flat'?'selected':''}>${tr('Effective annual rate / reducing balance','实际年利率／递减余额','Kadar efektif / baki berkurangan')}</option>
     </select>
    </label>
    <button class="button chrono-calc-submit" type="submit">${tr('Calculate','计算','Kira')}</button>
   </form>

   <p id="buyingLoanError" class="tool-error" role="alert"></p>
   <div id="buyingLoanBreakdown" class="tools-breakdown" aria-live="polite"></div>
   <div class="tools-panel-actions">
    <a class="button whatsapp-action chrono-budget-wa" id="buyingLoanWa" href="https://wa.me/${esc(phone)}" target="_blank" rel="noopener"><span>${tr('Send Budget Card to Danny on WhatsApp','一键发送预算卡片给 Danny (WhatsApp)','Hantar Kad Bajet ke WhatsApp Danny')}</span> <span aria-hidden="true">↗</span></a>
   </div>
   <small>${tr('Malaysian hire-purchase estimate only. Bank interest rates, processing fees, insurance and final approval depend on individual bank assessment. This is not a financing offer.','仅作马来西亚汽车贷款（Hire-Purchase）估算参考。实际银行利率、手续费、车险及最终审批取决于银行评估，并非正式贷款承诺。','Anggaran sewa beli Malaysia sahaja. Kadar faedah bank, fi pemprosesan, insurans dan kelulusan akhir bergantung pada penilaian bank. Ini bukan tawaran pembiayaan rasmi.')}</small>
  </section>

  <section class="tool-panel chrono-panel" id="roadTaxTool">
   <div class="tool-panel-head">
    <div>
     <span class="chrono-kicker">JPJ LKM · SEMENANJUNG</span>
     <h2>${tr('Annual road tax','年度路税','Cukai jalan tahunan')}</h2>
    </div>
    <span class="tool-panel-badge">${tr('Peninsular Malaysia LKM','西马 JPJ 路税','LKM Semenanjung')}</span>
   </div>
   <div class="tool-quick-chips" role="group" aria-label="${tr('Common engine displacements','常见引擎排量','Kapasiti enjin biasa')}">
    ${[[1498,'1.5L (1,498 cc)'],[1998,'2.0L (1,998 cc)'],[2494,'2.5L (2,494 cc)'],[2995,'3.0L (2,995 cc)'],[3799,'3.8L (3,799 cc)']].map(([ccVal,ccLabel])=>`<button type="button" class="tool-chip" data-quick-cc="${ccVal}">${ccLabel}</button>`).join('')}
   </div>
   <form id="buyingTax" class="chrono-form" novalidate>
    <label>${tr('Exact engine capacity (cc)','准确引擎排量（cc）','Kapasiti enjin tepat (cc)')}<input name="cc" type="number" min="1" max="10000" step="1" value="${initialCc}" required></label>
    <label>${tr('JPJ registration class','JPJ 注册类别','Kelas pendaftaran JPJ')}
     <select name="code" required>
      <option value="">${tr('Choose the class on your registration','请选择注册证上的类别','Pilih kelas pada dokumen pendaftaran')}</option>
      <option value="AB">AB — ${tr('Private saloon / individual','私人轿车／个人','Saloon persendirian / individu')}</option>
      <option value="AC">AC — ${tr('Private saloon / company','私人轿车／公司','Saloon persendirian / syarikat')}</option>
      <option value="AD">AD — ${tr('Private non-saloon (SUV/MPV) / individual','私人非轿车（SUV/MPV）／个人','Bukan saloon (SUV/MPV) / individu')}</option>
      <option value="AE">AE — ${tr('Private non-saloon (SUV/MPV) / company','私人非轿车（SUV/MPV）／公司','Bukan saloon (SUV/MPV) / syarikat')}</option>
     </select>
    </label>
    <p>${tr('Peninsular Malaysia · petrol/diesel only. Choose the class on the registration document; body style alone does not confirm the class.','仅适用于马来半岛汽油／柴油车。请按注册文件选择类别，不能只凭车身外形判断。','Semenanjung Malaysia · petrol/diesel sahaja. Pilih kelas pada dokumen pendaftaran, bukan berdasarkan bentuk badan sahaja.')}</p>
    <button class="button" type="submit">${tr('Calculate road tax','计算路税','Kira cukai jalan')}</button>
   </form>
   <output class="tools-result" id="buyingTaxResult" aria-live="polite"></output>
   <p id="buyingTaxError" class="tool-error" role="alert"></p>
   <div id="buyingTaxBreakdown" class="tools-breakdown" aria-live="polite"></div>
   <aside class="tools-lkm-notice" aria-label="${tr('East Malaysia and EV LKM notice','东马及电动车路税提示','Notis LKM Malaysia Timur & EV')}">
    <strong>${tr('East Malaysia & EV LKM Notice','东马（沙巴／砂拉越）与电动车（EV）路税说明','Notis Cukai Jalan Malaysia Timur & EV')}</strong>
    <p>${tr('Sabah, Sarawak, Labuan, Langkawi, and Battery Electric Vehicles (EVs) follow separate JPJ road tax schedules and are not covered by this Peninsular ICE calculator. Confirm your registration region & fuel type with Danny.',
     '沙巴、砂拉越、纳闽、浮罗交怡及纯电动车（EV）采用不同的 JPJ 路税计算表，不适用以上西马燃油车累进费率。购车注册前可向 Danny 确认对应费用。',
     'Sabah, Sarawak, Labuan, Langkawi dan Kenderaan Elektrik Bateri (EV) mengikut jadual kadar LKM JPJ yang berasingan dan tidak menggunakan pengiraan ICE Semenanjung di atas. Sahkan wilayah pendaftaran & jenis kuasa dengan Danny.')}</p>
   </aside>
   <small>${tr('Excludes insurance and processing fees. EVs, East Malaysia, duty-free islands and other classes follow separate JPJ schedules.','不含保险及手续费。电动车、东马、免税岛和其他车辆类别适用不同的 JPJ 费率表。','Tidak termasuk insurans dan fi. EV, Malaysia Timur, pulau bebas cukai dan kelas lain memerlukan jadual JPJ yang berkenaan.')}</small>
   <p><a href="${JPJ_SOURCE}" target="_blank" rel="noopener">${tr('Official JPJ schedule — sections 1.1.2–1.1.4 ↗','JPJ 官方费率表 — 第 1.1.2–1.1.4 节 ↗','Jadual rasmi JPJ — seksyen 1.1.2–1.1.4 ↗')}</a></p>
   <p>${tr('Source checked 21 October 2026. Confirm the final amount with JPJ before registration.','资料核对日期：2026 年 10 月 21 日。注册前请向 JPJ 确认最终金额。','Sumber disemak 21 Oktober 2026. Sahkan amaun akhir dengan JPJ sebelum pendaftaran.')}</p>
  </section>
 </div>

 <section class="tools-utilities-section" aria-labelledby="jpjUtilitiesHeading">
  <div class="tools-utilities-head">
   <p class="eyebrow">${tr('OFFICIAL MALAYSIAN MOTORING RESOURCES','马来西亚官方拥车与注册指南','SUMBER RASMI PEMILIKAN KERETA MALAYSIA')}</p>
   <h2 id="jpjUtilitiesHeading">${tr('JPJ & Recond Ownership Utilities','JPJ 与进口车上牌实用工具','Utiliti JPJ & Pemilikan Kereta Recond')}</h2>
   <p>${tr('Direct links to official Malaysian government and inspection portals. Selecting an external link below opens the official service in a new tab.', '以下为马来西亚陆路交通局（JPJ）及验车机构的官方链接。点击外部链接将在新标签页打开官方网站。', 'Pautan terus ke portal rasmi kerajaan Malaysia dan pemeriksaan kenderaan. Memilih pautan luar di bawah akan membuka laman rasmi dalam tab baharu.')}</p>
  </div>
  <div class="tools-utilities-grid">
   <article class="utility-card">
    <span class="utility-badge">${tr('Official Portal','官方网站','Portal Rasmi')}</span>
    <h3>${tr('JPJ mySIKAP Public Portal','JPJ mySIKAP 公众门户','Portal Awam mySIKAP JPJ')}</h3>
    <p>${tr('Check vehicle registration status, road tax (LKM) validity, and number plate running numbers directly on the Road Transport Department Malaysia portal.','直接在马来西亚陆路交通局（JPJ）官方门户查询车辆注册状态、路税（LKM）有效期及最新车牌号段。','Semak status pendaftaran kenderaan, tempoh sah cukai jalan (LKM), dan nombor pendaftaran terkini terus di portal rasmi JPJ Malaysia.')}</p>
    <a class="utility-link" href="https://public.jpj.gov.my/" target="_blank" rel="noopener noreferrer">${tr('Open public.jpj.gov.my','访问 public.jpj.gov.my','Buka public.jpj.gov.my')} <span aria-hidden="true">↗</span></a>
   </article>
   <article class="utility-card">
    <span class="utility-badge">${tr('Official Tariff PDF','官方费率文件','Jadual Rasmi PDF')}</span>
    <h3>${tr('JPJ LKM Road Tax Schedule','JPJ LKM 路税计算指南','Garis Panduan Kadar Fi LKM JPJ')}</h3>
    <p>${tr('Download the official JPJ Motor Vehicle Licence (LKM) calculation guideline PDF covering progressive displacement rates above 1,600 cc.','下载马来西亚 JPJ 官方路税（LKM）计算指南 PDF 原件，涵盖 1,600 cc 以上累进排量费率表。','Muat turun PDF garis panduan rasmi pengiraan Lesen Kenderaan Motor (LKM) JPJ termasuk kadar progresif melebihi 1,600 cc.')}</p>
    <a class="utility-link" href="${JPJ_SOURCE}" target="_blank" rel="noopener noreferrer">${tr('View official JPJ PDF','查看 JPJ 官方 PDF','Lihat PDF rasmi JPJ')} <span aria-hidden="true">↗</span></a>
   </article>
   <article class="utility-card">
    <span class="utility-badge">${tr('Inspection Authority','法定验车机构','Badan Pemeriksaan')}</span>
    <h3>${tr('PUSPAKOM Vehicle Inspection','PUSPAKOM 验车中心','Pemeriksaan Kenderaan PUSPAKOM')}</h3>
    <p>${tr('Every imported reconditioned vehicle undergoes mandatory PUSPAKOM B2 inspection and customs verification before JPJ registration.', '每辆进口 RECOND 车在 JPJ 正式注册上牌前，均须通过 PUSPAKOM B2 法定验车与关税文件核验。', 'Setiap kereta recond import menjalani pemeriksaan wajib PUSPAKOM B2 dan pengesahan kastam sebelum pendaftaran JPJ.')}</p>
    <a class="utility-link" href="https://www.puspakom.com.my/" target="_blank" rel="noopener noreferrer">${tr('Open puspakom.com.my','访问 puspakom.com.my','Buka puspakom.com.my')} <span aria-hidden="true">↗</span></a>
   </article>
   <article class="utility-card utility-card--highlight">
    <span class="utility-badge">${tr('Direct Assistance','Danny 专人协助','Bantuan Terus')}</span>
    <h3>${tr('AP, Number Plate & NCD Transfer','AP 文件、选牌与 NCD 转移协助','Bantuan AP, Nombor Plat & Pindah NCD')}</h3>
    <p>${tr('Have questions about auction report verification, JPJ number plate tender/interchange, or transferring your insurance NCD to a recond car? Ask Danny directly.','对原始拍卖报告核对、JPJ 投标车牌／保留旧车牌或车险 NCD 转移有疑问？直接通过 WhatsApp 咨询 Danny。','Ada soalan mengenai semakan laporan lelong, bidaan/tukar nombor plat JPJ, atau pemindahan NCD insurans ke kereta recond? Tanya Danny terus.')}</p>
    <a class="utility-link" href="${esc(waWithAttr('Hi Danny, I have a question about JPJ registration, road tax, or financing for a recond car.'))}" target="_blank" rel="noopener">${tr('Ask Danny on WhatsApp','WhatsApp 咨询 Danny','Tanya Danny di WhatsApp')} <span aria-hidden="true">↗</span></a>
   </article>
  </div>
 </section>`;

 const loan=host.querySelector('#buyingLoan'),tax=host.querySelector('#buyingTax'),presetSelect=host.querySelector('#buyingCarPreset'),presetLink=host.querySelector('#buyingPresetLink');
 const syncRangesFromInputs=()=>{
  ['price','down','years','rate'].forEach(field=>{
   const input=loan.elements[field];
   const range=loan.querySelector(`[data-sync-range="${field}"]`);
   if(!input||!range)return;
   const raw=Number(input.value);
   if(Number.isFinite(raw)){
    const min=Number(range.min),max=Number(range.max);
    range.value=String(Math.min(max,Math.max(min,raw)));
   }
   setRangeProgress(range);
  });
 };

 let latestTaxInfo=null;

 const refreshWaBudgetCard=(loanData)=>{
  const waBtn=host.querySelector('#buyingLoanWa');
  if(!waBtn||!loanData)return;
  const {price,down,depositRm,principal,years,rate,method,monthly}=loanData;
  const selectedCar=cars.find(c=>c.id===presetSelect?.value);
  const carLine=selectedCar
   ?`Car: ${[selectedCar.year,selectedCar.make,selectedCar.model,selectedCar.variant].filter(Boolean).join(' ')} (Stock #${selectedCar.stockId})`
   :`Budget target: ${wholeMoney(price)} (Custom price)`;
  const taxLine=latestTaxInfo
   ?`\nEst. Peninsular LKM road tax: ${money(latestTaxInfo.annual)}/year (${latestTaxInfo.cc.toLocaleString('en-MY')} cc, Class ${latestTaxInfo.code})`
   :'';
  const msg=[
   'Hi Danny, here is my Budget Card from your website:',
   carLine,
   `Vehicle price: ${money(price)}`,
   `Down payment: ${down}% (${money(depositRm)})`,
   `Loan principal: ${money(principal)}`,
   `Tenure & rate: ${years} years at ${rate}% p.a. (${method==='flat'?'Flat rate':'Reducing balance'})`,
   `Estimated monthly: ${money(monthly)}/month${taxLine}`,
   'Could we discuss bank options and viewing availability?'
  ].join('\n');
  waBtn.href=waWithAttr(msg);
 };

 let latestLoanInfo=null;

 const runLoan=e=>{
  e?.preventDefault();
  syncRangesFromInputs();
  const values=Object.fromEntries(new FormData(loan));
  const breakdownEl=host.querySelector('#buyingLoanBreakdown');
  const dialSub=host.querySelector('#chronoDialSub');
  const tenureBadge=host.querySelector('#chronoTenureBadge');
  const prinArc=host.querySelector('#chronoPrincipalArc');
  const intArc=host.querySelector('#chronoInterestArc');

  try{
   const price=Number(values.price),down=Number(values.down),years=Number(values.years),rate=Number(values.rate),method=values.method;
   if(!Number.isFinite(price)||price<=0||!Number.isFinite(down)||down<0||down>100)throw Error(tr('Check the price and deposit (0%–100%).','请检查车价和首付比例（0%–100%）。','Semak harga kereta dan deposit (0%–100%).'));
   if(!Number.isInteger(years)||years<1||years>9||!Number.isFinite(rate)||rate<0||rate>30)throw Error(tr('Choose a tenure between 1–9 years and a valid annual rate.','请选择 1–9 年贷款期限及有效年利率。','Pilih tempoh 1–9 tahun dan kadar tahunan yang sah.'));
   const depositRm=price*(down/100);
   const principal=Math.max(0,price-depositRm);
   const result=principal===0?{monthly:0,totalInterest:0,totalPaid:0,rows:[]}:loanSchedule(principal,years,rate,method);
   host.querySelector('#buyingMonthly').textContent=money(result.monthly)+' / '+tr('month','月','bulan');
   host.querySelector('#buyingLoanError').textContent='';
   if(tenureBadge)tenureBadge.textContent=`${years} ${tr('YRS','年','THN')}`;
   if(dialSub){
    dialSub.innerHTML=`<span>${tr('Deposit','首付','Deposit')}: <strong>${wholeMoney(depositRm)}</strong></span><span>${tr('Loan','贷款','Pinjaman')}: <strong>${wholeMoney(principal)}</strong></span>`;
   }

   const totalOutlay=Math.max(1,depositRm+principal+result.totalInterest);
   const depPct=Math.round((depositRm/totalOutlay)*100);
   const prinPct=Math.round((principal/totalOutlay)*100);
   const intPct=Math.max(0,100-depPct-prinPct);

   const circ=314.16;
   if(prinArc){
    const filledRatio=Math.min(1,(principal+result.totalInterest)/totalOutlay);
    prinArc.setAttribute('stroke-dashoffset',String((circ*(1-filledRatio)).toFixed(2)));
   }
   if(intArc){
    const intRatio=Math.min(1,result.totalInterest/totalOutlay);
    intArc.setAttribute('stroke-dashoffset',String((circ*(1-intRatio)).toFixed(2)));
   }

   host.querySelectorAll('[data-quick-price]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.quickPrice)===price));
   host.querySelectorAll('[data-quick-down]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.quickDown)===down));
   host.querySelectorAll('[data-quick-years]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.quickYears)===years));

   const selectedCar=cars.find(c=>c.id===presetSelect?.value);
   if(breakdownEl){
    const budgetTitle=selectedCar
     ?`${[selectedCar.year,selectedCar.make,selectedCar.model].filter(Boolean).join(' ')} · #${selectedCar.stockId}`
     :tr('Custom Budget Card','自定义购车预算卡','Kad Bajet Tersuai');
    breakdownEl.innerHTML=`<div class="chrono-budget-card">
     <div class="chrono-budget-head">
      <span>${esc(budgetTitle)}</span>
      <strong>${money(result.monthly)}/${tr('mo','月','bln')}</strong>
     </div>
     <div class="tools-visual-meter" aria-hidden="true">
      <div class="tools-meter-bar">
       <span class="meter-seg is-deposit" style="width:${depPct}%"></span>
       <span class="meter-seg is-principal" style="width:${prinPct}%"></span>
       <span class="meter-seg is-interest" style="width:${intPct}%"></span>
      </div>
      <div class="tools-meter-legend">
       <span><i class="dot is-deposit"></i>${tr('Deposit','首付','Deposit')} ${depPct}%</span>
       <span><i class="dot is-principal"></i>${tr('Principal','本金','Prinsipal')} ${prinPct}%</span>
       <span><i class="dot is-interest"></i>${tr('Interest','利息','Faedah')} ${intPct}%</span>
      </div>
     </div>
    </div>
    <dl class="tools-breakdown-grid">
     <div><dt>${tr('Vehicle price','车辆价格','Harga kereta')}</dt><dd>${money(price)}</dd></div>
     <div><dt>${tr('Down payment','首付金额','Bayaran pendahuluan')} (${down}%)</dt><dd>${money(depositRm)}</dd></div>
     <div><dt>${tr('Loan principal','贷款本金','Prinsipal pinjaman')}</dt><dd>${money(principal)}</dd></div>
     <div><dt>${tr('Estimated total interest','预计总利息','Anggaran jumlah faedah')}</dt><dd>${money(result.totalInterest)}</dd></div>
     <div><dt>${tr('Total amount payable','贷款本息合计','Jumlah bayaran balik')}</dt><dd>${money(result.totalPaid)}</dd></div>
     <div><dt>${tr('Tenure & basis','期限与计算方式','Tempoh & kaedah')}</dt><dd>${years*12} ${tr('months','期（月）','bulan')} · ${method==='flat'?tr('Flat rate','平息','Kadar rata'):tr('Reducing balance','递减余额','Baki berkurangan')}</dd></div>
    </dl>`;
   }
   latestLoanInfo={price,down,depositRm,principal,years,rate,method,monthly:result.monthly};
   refreshWaBudgetCard(latestLoanInfo);
  }catch(err){
   latestLoanInfo=null;
   host.querySelector('#buyingLoanError').textContent=err.message;
   host.querySelector('#buyingMonthly').textContent='—';
   if(dialSub)dialSub.textContent='';
   if(breakdownEl)breakdownEl.innerHTML='';
  }
 };

 const runTax=e=>{
  e?.preventDefault();
  const values=Object.fromEntries(new FormData(tax));
  const breakdownEl=host.querySelector('#buyingTaxBreakdown');
  try{
   const cc=Number(values.cc),code=values.code;
   if(!Number.isInteger(cc)||cc<1||cc>10000||!['AB','AC','AD','AE'].includes(code)){
    throw new Error(tr('Enter the exact cc and choose a registration class to see an estimate.','输入准确排量并选择注册类别，才会显示估算。','Masukkan cc tepat dan pilih kelas pendaftaran untuk melihat anggaran.'));
   }
   const lkm=lkmBandSummary(cc,code);
   latestTaxInfo={cc,code,annual:lkm.annual};
   host.querySelector('#buyingTaxResult').textContent=money(lkm.annual)+' / '+tr('year','年','tahun');
   host.querySelector('#buyingTaxError').textContent='';
   host.querySelectorAll('[data-quick-cc]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.quickCc)===cc));
   if(breakdownEl){
    const formulaText=lkm.isFlatBand
     ?tr(`Flat band (≤1,600 cc): ${money(lkm.baseFee)}`,`固定排量档（≤1,600 cc）：${money(lkm.baseFee)}`,`Kadar tetap (≤1,600 cc): ${money(lkm.baseFee)}`)
     :`${money(lkm.baseFee)} + (${lkm.excessCc.toLocaleString('en-MY')} cc × RM ${lkm.progressiveRate.toFixed(2)})`;
    breakdownEl.innerHTML=`<dl class="tools-breakdown-grid">
     <div><dt>${tr('12-month LKM rate','12 个月路税','Kadar LKM 12 bulan')}</dt><dd>${money(lkm.annual)}</dd></div>
     <div><dt>${tr('6-month LKM base','6 个月路税基准','Kadar asas 6 bulan')}</dt><dd>${money(lkm.sixMonth)}</dd></div>
     <div><dt>${tr('Engine displacement','引擎排量','Kapasiti enjin')}</dt><dd>${cc.toLocaleString('en-MY')} cc</dd></div>
     <div><dt>${tr('Registration class','注册类别','Kelas pendaftaran')}</dt><dd>${esc(code)}</dd></div>
     <div class="tools-breakdown-wide"><dt>${tr('Peninsular LKM formula','西马 LKM 累进公式','Formula LKM Semenanjung')}</dt><dd>${esc(formulaText)}</dd></div>
    </dl>`;
   }
   if(latestLoanInfo)refreshWaBudgetCard(latestLoanInfo);
  }catch(err){
   latestTaxInfo=null;
   host.querySelector('#buyingTaxError').textContent=err.message;
   host.querySelector('#buyingTaxResult').textContent='—';
   if(breakdownEl)breakdownEl.innerHTML='';
   host.querySelectorAll('[data-quick-cc]').forEach(btn=>btn.classList.remove('is-active'));
   if(latestLoanInfo)refreshWaBudgetCard(latestLoanInfo);
  }
 };

 loan.onsubmit=runLoan;
 const clearCarSelection=()=>{
  if(presetSelect)presetSelect.value='';
  if(presetLink){
   presetLink.href=`${base}#showroom`;
   presetLink.textContent=tr('Browse showroom →','浏览现车 →','Lihat showroom →');
  }
 };

 loan.querySelectorAll('[data-sync-range]').forEach(range=>{
  setRangeProgress(range);
  range.addEventListener('input',()=>{
   const field=range.dataset.syncRange;
   const target=loan.elements[field];
   if(target)target.value=range.value;
   setRangeProgress(range);
   if(field==='price')clearCarSelection();
   runLoan();
  });
 });

 loan.oninput=event=>{
  if(event.target===loan.elements.price)clearCarSelection();
  runLoan();
 };
 loan.onchange=()=>runLoan();
 tax.onsubmit=runTax;
 tax.oninput=()=>runTax();
 tax.onchange=()=>runTax();

 host.querySelectorAll('[data-quick-price]').forEach(btn=>{
  btn.onclick=()=>{
   loan.elements.price.value=btn.dataset.quickPrice;
   clearCarSelection();
   runLoan();
  };
 });
 host.querySelectorAll('[data-quick-down]').forEach(btn=>{
  btn.onclick=()=>{
   loan.elements.down.value=btn.dataset.quickDown;
   runLoan();
  };
 });
 host.querySelectorAll('[data-quick-years]').forEach(btn=>{
  btn.onclick=()=>{
   loan.elements.years.value=btn.dataset.quickYears;
   runLoan();
  };
 });
 host.querySelectorAll('[data-quick-cc]').forEach(btn=>{
  btn.onclick=()=>{
   tax.elements.cc.value=btn.dataset.quickCc;
   runTax();
  };
 });

 if(presetSelect){
  presetSelect.onchange=()=>{
   const picked=cars.find(c=>c.id===presetSelect.value);
   if(picked){
    loan.elements.price.value=String(picked.priceRm);
    tax.elements.cc.value=String(inferEngineCc(picked));
    tax.elements.code.value='';
    if(presetLink){
     presetLink.href=`${base}vehicle/${encodeURIComponent(picked.id)}/`;
     presetLink.textContent=tr('View selected car →','查看该车辆 →','Lihat kereta dipilih →');
    }
   }else {
    tax.elements.cc.value='';
    tax.elements.code.value='';
    if(presetLink){
    presetLink.href=`${base}#showroom`;
    presetLink.textContent=tr('Browse showroom →','浏览现车 →','Lihat showroom →');
    }
   }
   runTax();
   runLoan();
  };
 }

 runTax();
 runLoan();
}
