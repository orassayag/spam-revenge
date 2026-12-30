class LocalDataModel {

    constructor(data) {
        const { ipv4Address = null, subnetMask = null } = data || {};
        this.localIPAddress = ipv4Address;
        this.subnetIPAddress = subnetMask;
        this.publicIPAddress = null;
    }
}

module.exports = LocalDataModel;