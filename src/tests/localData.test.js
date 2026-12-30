const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const { LocalDataModel } = require('../core/models');
const { localUtils, validationUtils } = require('../utils');
const localService = require('../services/files/local.service');
const puppeteerService = require('../services/files/puppeteer.service');
const { ResponseDataModel } = require('../core/models');

test('LocalDataModel handles null and undefined data without throwing TypeError', () => {
    const fromNull = new LocalDataModel(null);
    assert.equal(fromNull.localIPAddress, null);
    assert.equal(fromNull.subnetIPAddress, null);
    assert.equal(fromNull.publicIPAddress, null);

    const fromUndefined = new LocalDataModel(undefined);
    assert.equal(fromUndefined.localIPAddress, null);
    assert.equal(fromUndefined.subnetIPAddress, null);
    assert.equal(fromUndefined.publicIPAddress, null);
});

test('localUtils.getLocalData returns valid IPv4 data on the host OS', () => {
    const data = localUtils.getLocalData();
    assert.ok(data, 'Expected local data to be non-null on a host with IPv4 networking');
    assert.equal(validationUtils.isValidIPAddress(data.ipv4Address), true);
    assert.equal(validationUtils.isValidIPAddress(data.subnetMask), true);

    const model = new LocalDataModel(data);
    assert.equal(model.localIPAddress, data.ipv4Address);
    assert.equal(model.subnetIPAddress, data.subnetMask);
});

test('localUtils.getLocalData selects non-internal IPv4 interface on Linux/macOS without vEthernet', (t) => {
    t.mock.method(os, 'networkInterfaces', () => ({
        lo: [
            { address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', internal: true },
            { address: '::1', netmask: 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', family: 'IPv6', internal: true }
        ],
        eth0: [
            { address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::', family: 'IPv6', internal: false },
            { address: '192.168.1.42', netmask: '255.255.255.0', family: 'IPv4', internal: false }
        ]
    }));

    const data = localUtils.getLocalData();
    assert.deepEqual(data, {
        ipv4Address: '192.168.1.42',
        subnetMask: '255.255.255.0'
    });
});

test('localUtils.getLocalData supports numeric family 4 (Node 18.0-18.3) and prefers vEthernet when present', (t) => {
    t.mock.method(os, 'networkInterfaces', () => ({
        eth0: [
            { address: '10.0.0.5', netmask: '255.255.255.0', family: 4, internal: false }
        ],
        'vEthernet (Default Switch)': [
            { address: '172.24.160.1', netmask: '255.255.240.0', family: 4, internal: false }
        ]
    }));

    const data = localUtils.getLocalData();
    assert.deepEqual(data, {
        ipv4Address: '172.24.160.1',
        subnetMask: '255.255.240.0'
    });
});

test('localUtils.getLocalData falls back to internal IPv4 if no external IPv4 exists and returns null when none exist', (t) => {
    t.mock.method(os, 'networkInterfaces', () => ({
        lo0: [
            { address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', internal: true }
        ]
    }));
    assert.deepEqual(localUtils.getLocalData(), {
        ipv4Address: '127.0.0.1',
        subnetMask: '255.0.0.0'
    });

    t.mock.method(os, 'networkInterfaces', () => ({
        lo0: [
            { address: '::1', netmask: 'ffff:ffff:ffff:ffff::', family: 'IPv6', internal: true }
        ]
    }));
    assert.equal(localUtils.getLocalData(), null);
});

test('localService.setLocalData populates LocalDataModel without crashing on non-vEthernet hosts', async (t) => {
    t.mock.method(os, 'networkInterfaces', () => ({
        eth0: [
            { address: '192.168.10.20', netmask: '255.255.255.0', family: 'IPv4', internal: false }
        ]
    }));
    t.mock.method(puppeteerService, 'getResponseData', async () => {
        const responseDataModel = new ResponseDataModel();
        responseDataModel.publicIPAddress = '203.0.113.10';
        return responseDataModel;
    });

    await localService.setLocalData();
    assert.equal(localService.localDataModel.localIPAddress, '192.168.10.20');
    assert.equal(localService.localDataModel.subnetIPAddress, '255.255.255.0');
    assert.equal(localService.localDataModel.publicIPAddress, '203.0.113.10');
});

test('localService.setLocalData throws domain error 1000015 instead of TypeError when no IPv4 interface exists', async (t) => {
    t.mock.method(os, 'networkInterfaces', () => ({}));
    t.mock.method(puppeteerService, 'getResponseData', async () => {
        const responseDataModel = new ResponseDataModel();
        responseDataModel.publicIPAddress = '203.0.113.10';
        return responseDataModel;
    });

    await assert.rejects(
        () => localService.setLocalData(),
        /Local localIPAddress data field contains empty or invalid IP address: null \(1000015\)/
    );
});
