'use strict';

// Regression test for: "doc.apiValues is not a function"
// When a document contains an embedded subdocument (a device)
// which in turn contains a plain nested object (a location reference),
// mongoose's toObject transform is called for the deep plain object too,
// which has no .apiValues() method. apiValues() must not fail in that case.

const t = require('tap');
const { test } = t;

const mongoose = require('mongoose');
const BackwardWrapper = require('./BackwardWrapper.js');

const bw = new BackwardWrapper(t);

let _id = null;

test('mongoose db initialization', async () => {
    await bw.createConnection();
});

test('schema initialization', async t => {
    // - `device` is an embedded subdocument
    // - `device.location` is a plain nested object without apiValues
    const sensorSchema = mongoose.Schema({
        serialNumber: String,
        device: {
            name: String,
            location: {
                id: Number,
                name: String
            }
        }
    });

    bw.conn.model('Sensor', sensorSchema);

    t.ok(bw.conn.models.Sensor);
});

test('clean up test collections', async () => {
    await bw.conn.models.Sensor.deleteMany({}).exec();
});

test('initialization of API server', async t => {
    await bw.createServer({
        models: bw.conn.models,
        setDefaults: true
    });

    t.ok(bw.fastify.mongooseAPI.apiRouters.Sensor);
});

test('POST item with deep nested object', async t => {
    const response = await bw.inject(t, {
        method: 'POST',
        url: '/api/sensors',
        payload: {
            serialNumber: 'SN-12345',
            device: {
                name: 'boiler-room-gateway',
                location: {
                    id: 598,
                    name: 'Main Plant (Room 2)'
                }
            }
        }
    });

    const responseBody = response.json();
    t.match(
        responseBody,
        {
            serialNumber: 'SN-12345',
            device: {
                name: 'boiler-room-gateway',
                location: {
                    id: 598,
                    name: 'Main Plant (Room 2)'
                }
            }
        },
        'POST api response matches expected'
    );
    _id = responseBody._id;
    t.ok(_id, '_id generated');
});

test('GET item with deep nested object', async t => {
    const response = await bw.inject(t, {
        method: 'GET',
        url: '/api/sensors/' + _id
    });

    t.match(
        response.json(),
        {
            serialNumber: 'SN-12345',
            device: {
                name: 'boiler-room-gateway',
                location: {
                    id: 598,
                    name: 'Main Plant (Room 2)'
                }
            }
        },
        'GET api ok: deep nested object returned without apiValues error'
    );
});

test('LIST items with deep nested object', async t => {
    const response = await bw.inject(t, {
        method: 'GET',
        url: '/api/sensors'
    });

    const items = response.json().items;
    t.equal(items.length, 1, 'One item listed');
    t.match(
        items[0],
        {
            serialNumber: 'SN-12345',
            device: {
                name: 'boiler-room-gateway',
                location: {
                    id: 598,
                    name: 'Main Plant (Room 2)'
                }
            }
        },
        'LIST api ok: deep nested object returned without apiValues error'
    );
});

test('Shutdown API server', async () => {
    await bw.fastify.close();
});
