// 几个测试文件公用的：各种“静下来”的世界。同一份本体的起始只算一次，后面都用抄本
import 本体 from './经济本体.mjs';
import { 起始 as 真起始, 过一季, 活货 } from './经济.mjs';
const 算过 = new Map();
export const 起始 = (o, 种子 = 1) => { const 键 = JSON.stringify(o); if (!算过.has(键)) 算过.set(键, 真起始(o)); return { ...structuredClone(算过.get(键)), 种子 }; };
export const 抄 = (改 = () => {}) => { const o = structuredClone(本体); 改(o); return o; };
export const 太平 = (o) => { for (const 事 of Object.values(o.事)) 事.几率 = 0; return o; };
export const 无新技术 = (o) => { for (const 技 of Object.values(o.技术)) delete 技.兴起; return o; };
export const 不长学识 = (o) => { delete o.知识; return o; };
export const 静世 = (改 = () => {}) => 抄((o) => { 太平(o); 无新技术(o); 不长学识(o); for (const 地 of Object.values(o.地)) 地.增长 = 0; 改(o); });
// 走 n 季，取某地某物的平均价
export function 均价(o, 地, 物, n, 先 = () => {}) { const 世 = 起始(o); 先(o, 世); let 和 = 0; for (let i = 0; i < n; i++) { 过一季(o, 世); 和 += 世.价[地][物]; } return 和 / n; }
export const 比 = (o, 地, 物, n, 先) => 均价(o, 地, 物, n, 先) / 均价(o, 地, 物, n);
export const 活世 = (改 = () => {}) => 抄((o) => { 太平(o); 无新技术(o); 改(o); });
export const 走完 = (o, n, 先 = () => {}) => { const 世 = 起始(o); 先(世); for (let i = 0; i < n; i++) 过一季(o, 世); return 世; };
