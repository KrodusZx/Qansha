'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../flights.js'),'utf8');
const captured=source.replace("document.addEventListener('DOMContentLoaded',init);",
  "globalThis.flightTest={toInstant,cleanRecord,distance,formatOffset,span,stage};");
const context={document:{addEventListener(){}},Date,Intl,Number,Math,String,Map,Set,JSON};
vm.runInNewContext(captured,context,{timeout:3000});
const f=context.flightTest;
test('airport UTC offsets preserve true flight chronology',()=>{
 assert.equal(new Date(f.toInstant('2027-01-12T05:55',480)).toISOString(),'2027-01-11T21:55:00.000Z');
 assert.equal(new Date(f.toInstant('2027-01-12T08:25',300)).toISOString(),'2027-01-12T03:25:00.000Z');
 assert.equal(f.formatOffset('330'),'+05:30');
 assert.equal(f.formatOffset('-210'),'-03:30');
});
test('flights reject invalid departure and arrival dates / airport codes',()=>{
 const good={number:'KC 268',from:'PEK',to:'ALA',depart:'2027-01-12T05:55',arrive:'2027-01-12T08:25',
 departTz:480,arriveTz:300,checkinHours:24,boardingMinutes:45};
 const cleaned=f.cleanRecord(good);
 assert.equal(cleaned.number,'KC 268');
 assert.equal(cleaned.departAt,Date.parse('2027-01-11T21:55:00Z'));
 assert.equal(cleaned.arriveAt,Date.parse('2027-01-12T03:25:00Z'));
 assert.equal(f.cleanRecord({...good,to:'PEK'}),null);
 assert.equal(f.cleanRecord({...good,depart:'2027-02-30T05:55'}),null);
 assert.equal(f.cleanRecord({...good,arrive:'2027-01-12T03:00',arriveTz:480}),null);
 assert.equal(f.cleanRecord({...good,checkinHours:0}),null);
 assert.equal(f.cleanRecord({...good,boardingMinutes:9}),null);
});
test('distance only calculated when airport positions are present',()=>{
 assert.ok(f.distance('PEK','ALA')>2500);
 assert.equal(f.distance('XYZ','ALA'),null);
});
test('PWA files and manifest are consistent',()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../flights.webmanifest'),'utf8'));
 const page=fs.readFileSync(path.join(__dirname,'../flights.html'),'utf8');
 const sw=fs.readFileSync(path.join(__dirname,'../flights-sw.js'),'utf8');
 assert.equal(manifest.start_url,'/flights.html');
 assert.equal(manifest.display,'standalone');
 assert.match(page,/id="flightDialog"/);
 assert.match(page,/id="closeFlightDialog"/);
 assert.match(page,/id="enableAlerts"/);
 assert.match(sw,/does not schedule background alerts/i);
});
