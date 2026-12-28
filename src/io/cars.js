/* The one way in for vehicle data: data/cars.json, written by the compiler of the vehicle repository and never edited here.
   { format, first: id shown on the first visit, cars: [{ id, name, brand, kind: moto | bike | car, eng: one line about the engine, ref: [PS, rpm, N·m, rpm, vehicle] as published, car: { real, est, note, src, acc, vmax, lim }, cfg: what core.js takes }] }
   The program knows no vehicle by name: a new one needs a new cars.json and m/<id>.bin, and no change of code. */
export const vehicles = fetch('data/cars.json').then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).then(d => { if (d.format !== 1 || !d.cars.length) throw Error('format ' + d.format); return d; });
