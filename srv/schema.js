
const cds = require('@sap/cds');
const { SELECT } = cds.ql;

const RATES = {
    A: 15,
    Air: 15,
    S: 5,
    Sea: 5,
    R: 8,
    Rail: 8
};

module.exports = cds.service.impl(async function () {

    const { Shipments, Packages } = this.entities;

    this.after('READ', Shipments, async (data, req) => {

        if (!data) return;

        const shipments = Array.isArray(data) ? data : [data];

        if (shipments.length === 0) return;

        // Identify shipments whose packages were not expanded
        const missingPackageIds = shipments
            .filter(s => s.ID && !Array.isArray(s.packages))
            .map(s => s.ID);

        const packagesByShipment = new Map();

        // Fetch packages separately if they were not expanded
        if (missingPackageIds.length > 0) {

            const rows = await cds.tx(req).run(
                SELECT.from(Packages)
                    .columns('parent_ID', 'weight')
                    .where({
                        parent_ID: { in: missingPackageIds }
                    })
            );

            // Group packages by their shipment ID
            for (const pkg of rows) {

                if (!packagesByShipment.has(pkg.parent_ID)) {
                    packagesByShipment.set(pkg.parent_ID, []);
                }

                packagesByShipment.get(pkg.parent_ID).push(pkg);
            }
        }

        // Calculate virtual fields for each shipment
        for (const shipment of shipments) {

            const packages = Array.isArray(shipment.packages)
                ? shipment.packages
                : packagesByShipment.get(shipment.ID) || [];

            const totalWeight = packages.reduce(
                (sum, pkg) => sum + Number(pkg.weight || 0),
                0
            );

            const rate = RATES[shipment.mode] || 0;

            shipment.totalWeight = Number(totalWeight.toFixed(2));

            shipment.shippingFee = Number(
                (totalWeight * rate).toFixed(2)
            );
        }
    });
});
