const os = require('os');
const validationUtils = require('./validation.utils');

class LocalUtils {

    constructor() { }

    isValidIPv4Interface(iface, includeInternal) {
        if (!iface) {
            return false;
        }
        if (!includeInternal && iface.internal) {
            return false;
        }
        if (iface.family !== 'IPv4' && iface.family !== 4) {
            return false;
        }
        return validationUtils.isValidIPAddress(iface.address) &&
            validationUtils.isValidIPAddress(iface.netmask);
    }

    findIPv4Interface(interfaces, includeInternal) {
        if (!validationUtils.isValidArray(interfaces)) {
            return null;
        }
        return interfaces.find(iface => this.isValidIPv4Interface(iface, includeInternal)) || null;
    }

    getLocalData() {
        const networkInterfaces = os.networkInterfaces();
        if (!networkInterfaces) {
            return null;
        }
        const preferredInterface = this.findIPv4Interface(
            networkInterfaces['vEthernet (Default Switch)'],
            false
        );
        const match = preferredInterface ||
            Object.values(networkInterfaces)
                .map(interfaces => this.findIPv4Interface(interfaces, false))
                .find(Boolean) ||
            Object.values(networkInterfaces)
                .map(interfaces => this.findIPv4Interface(interfaces, true))
                .find(Boolean);
        if (!match) {
            return null;
        }
        return {
            ipv4Address: match.address,
            subnetMask: match.netmask
        };
    }
}

module.exports = new LocalUtils();