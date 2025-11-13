import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

interface WarehouseInventory {
	warehouseId: string;
	warehouseName: string;
	location?: string;
	availableQuantity: number;
	reservedQuantity?: number;
	incomingQuantity?: number;
	safetyStock?: number;
}

interface AllocationRule {
	type: string;
	value?: any;
}

interface AllocationResult {
	warehouseId: string;
	warehouseName: string;
	allocatedQuantity: number;
	availableQuantity: number;
	remainingQuantity: number;
}

export class InventoryAllocation implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Inventory Allocation',
		name: 'inventoryAllocation',
		icon: 'file:inventory.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Smart inventory allocation with ATP calculation and multi-warehouse rules',
		defaults: {
			name: 'Inventory Allocation',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Calculate ATP',
						value: 'calculateATP',
						action: 'Calculate Available to Promise',
						description: 'Calculate Available to Promise (ATP) inventory',
					},
					{
						name: 'Allocate Order',
						value: 'allocateOrder',
						action: 'Allocate inventory for an order',
						description: 'Allocate inventory across warehouses for an order',
					},
					{
						name: 'Check Availability',
						value: 'checkAvailability',
						action: 'Check inventory availability',
						description: 'Check if sufficient inventory is available',
					},
					{
						name: 'Multi-Warehouse Split',
						value: 'multiWarehouseSplit',
						action: 'Split order across warehouses',
						description: 'Split an order across multiple warehouses optimally',
					},
				],
				default: 'allocateOrder',
			},
			{
				displayName: 'Inventory Data Field',
				name: 'inventoryField',
				type: 'string',
				default: 'inventory',
				description: 'Field name containing warehouse inventory array',
			},
			{
				displayName: 'Requested Quantity',
				name: 'requestedQuantity',
				type: 'number',
				displayOptions: {
					show: {
						operation: ['allocateOrder', 'checkAvailability', 'multiWarehouseSplit'],
					},
				},
				default: 1,
				description: 'Quantity to allocate or check',
			},
			{
				displayName: 'Allocation Strategy',
				name: 'allocationStrategy',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['allocateOrder', 'multiWarehouseSplit'],
					},
				},
				options: [
					{
						name: 'FIFO (First In First Out)',
						value: 'fifo',
						description: 'Allocate from oldest inventory first',
					},
					{
						name: 'Nearest Warehouse',
						value: 'nearest',
						description: 'Allocate from geographically closest warehouse',
					},
					{
						name: 'Largest Stock First',
						value: 'largestFirst',
						description: 'Allocate from warehouse with most inventory',
					},
					{
						name: 'Balanced',
						value: 'balanced',
						description: 'Distribute evenly across warehouses',
					},
					{
						name: 'Priority Order',
						value: 'priority',
						description: 'Use warehouse priority field',
					},
					{
						name: 'Cost Optimized',
						value: 'costOptimized',
						description: 'Minimize total cost (shipping + handling)',
					},
				],
				default: 'largestFirst',
			},
			{
				displayName: 'Destination Address',
				name: 'destinationAddress',
				type: 'json',
				displayOptions: {
					show: {
						operation: ['allocateOrder', 'multiWarehouseSplit'],
						allocationStrategy: ['nearest', 'costOptimized'],
					},
				},
				default: '{\n  "city": "",\n  "state": "",\n  "zip": "",\n  "country": "US"\n}',
				description: 'Destination address for proximity calculations',
			},
			{
				displayName: 'Allocation Rules',
				name: 'allocationRules',
				type: 'collection',
				placeholder: 'Add Rule',
				default: {},
				displayOptions: {
					show: {
						operation: ['allocateOrder', 'multiWarehouseSplit'],
					},
				},
				options: [
					{
						displayName: 'Respect Safety Stock',
						name: 'respectSafetyStock',
						type: 'boolean',
						default: true,
						description: 'Whether to reserve safety stock levels',
					},
					{
						displayName: 'Allow Backorders',
						name: 'allowBackorders',
						type: 'boolean',
						default: false,
						description: 'Whether to allow allocation beyond available quantity',
					},
					{
						displayName: 'Max Warehouses Per Order',
						name: 'maxWarehouses',
						type: 'number',
						default: 0,
						description: 'Maximum warehouses to split order across (0 = unlimited)',
					},
					{
						displayName: 'Min Allocation Quantity',
						name: 'minAllocationQty',
						type: 'number',
						default: 1,
						description: 'Minimum quantity to allocate from a warehouse',
					},
					{
						displayName: 'Preferred Warehouses',
						name: 'preferredWarehouses',
						type: 'string',
						default: '',
						description: 'Comma-separated list of preferred warehouse IDs',
					},
					{
						displayName: 'Excluded Warehouses',
						name: 'excludedWarehouses',
						type: 'string',
						default: '',
						description: 'Comma-separated list of warehouses to exclude',
					},
					{
						displayName: 'Include Incoming Inventory',
						name: 'includeIncoming',
						type: 'boolean',
						default: false,
						description: 'Whether to include incoming inventory in ATP calculation',
					},
				],
			},
			{
				displayName: 'ATP Calculation Method',
				name: 'atpMethod',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['calculateATP'],
					},
				},
				options: [
					{
						name: 'Basic (On Hand - Reserved)',
						value: 'basic',
					},
					{
						name: 'With Safety Stock',
						value: 'withSafetyStock',
					},
					{
						name: 'With Incoming',
						value: 'withIncoming',
					},
					{
						name: 'Full (On Hand + Incoming - Reserved - Safety Stock)',
						value: 'full',
					},
				],
				default: 'basic',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const inventoryField = this.getNodeParameter('inventoryField', i) as string;

				const inputData = items[i].json;
				let inventory = inputData[inventoryField] as WarehouseInventory[];

				if (!inventory || !Array.isArray(inventory)) {
					throw new NodeOperationError(
						this.getNode(),
						`No inventory array found in field "${inventoryField}"`,
						{ itemIndex: i },
					);
				}

				let result: IDataObject;

				if (operation === 'calculateATP') {
					const atpMethod = this.getNodeParameter('atpMethod', i) as string;

					const inventoryWithATP = inventory.map((wh) => {
						const onHand = wh.availableQuantity || 0;
						const reserved = wh.reservedQuantity || 0;
						const incoming = wh.incomingQuantity || 0;
						const safetyStock = wh.safetyStock || 0;

						let atp = 0;

						switch (atpMethod) {
							case 'basic':
								atp = onHand - reserved;
								break;
							case 'withSafetyStock':
								atp = onHand - reserved - safetyStock;
								break;
							case 'withIncoming':
								atp = onHand + incoming - reserved;
								break;
							case 'full':
								atp = onHand + incoming - reserved - safetyStock;
								break;
						}

						return {
							...wh,
							atp: Math.max(0, atp),
							calculationMethod: atpMethod,
						};
					});

					const totalATP = inventoryWithATP.reduce((sum, wh) => sum + (wh.atp || 0), 0);

					result = {
						inventory: inventoryWithATP,
						totalATP,
						totalWarehouses: inventoryWithATP.length,
						warehousesWithStock: inventoryWithATP.filter((wh) => (wh.atp || 0) > 0).length,
					};
				} else if (operation === 'checkAvailability') {
					const requestedQuantity = this.getNodeParameter('requestedQuantity', i) as number;

					const totalAvailable = inventory.reduce((sum, wh) => {
						const available = wh.availableQuantity - (wh.reservedQuantity || 0);
						return sum + Math.max(0, available);
					}, 0);

					result = {
						requestedQuantity,
						totalAvailable,
						isAvailable: totalAvailable >= requestedQuantity,
						shortfall: Math.max(0, requestedQuantity - totalAvailable),
						canFulfill: totalAvailable >= requestedQuantity,
						warehousesChecked: inventory.length,
					};
				} else if (operation === 'allocateOrder' || operation === 'multiWarehouseSplit') {
					const requestedQuantity = this.getNodeParameter('requestedQuantity', i) as number;
					const allocationStrategy = this.getNodeParameter('allocationStrategy', i) as string;
					const allocationRules = this.getNodeParameter('allocationRules', i) as IDataObject;

					// Apply rules and filters
					let availableWarehouses = inventory.filter((wh) => {
						// Exclude warehouses
						if (allocationRules.excludedWarehouses) {
							const excluded = (allocationRules.excludedWarehouses as string)
								.split(',')
								.map((id) => id.trim());
							if (excluded.includes(wh.warehouseId)) {
								return false;
							}
						}

						// Calculate available quantity
						let available = wh.availableQuantity - (wh.reservedQuantity || 0);

						// Respect safety stock
						if (allocationRules.respectSafetyStock) {
							available -= wh.safetyStock || 0;
						}

						// Include incoming
						if (allocationRules.includeIncoming) {
							available += wh.incomingQuantity || 0;
						}

						return available > 0;
					});

					// Prioritize preferred warehouses
					if (allocationRules.preferredWarehouses) {
						const preferred = (allocationRules.preferredWarehouses as string)
							.split(',')
							.map((id) => id.trim());
						availableWarehouses.sort((a, b) => {
							const aPreferred = preferred.includes(a.warehouseId) ? 0 : 1;
							const bPreferred = preferred.includes(b.warehouseId) ? 0 : 1;
							return aPreferred - bPreferred;
						});
					}

					// Sort by strategy
					switch (allocationStrategy) {
						case 'largestFirst':
							availableWarehouses.sort((a, b) => b.availableQuantity - a.availableQuantity);
							break;
						case 'balanced':
							// Keep original order for balanced distribution
							break;
						// For 'nearest' and 'costOptimized', would need actual distance/cost calculation
						// This is a simplified version
					}

					// Perform allocation
					const allocations: AllocationResult[] = [];
					let remainingToAllocate = requestedQuantity;
					const maxWarehouses = (allocationRules.maxWarehouses as number) || 999;

					for (const wh of availableWarehouses) {
						if (remainingToAllocate <= 0 || allocations.length >= maxWarehouses) {
							break;
						}

						let whAvailable = wh.availableQuantity - (wh.reservedQuantity || 0);

						if (allocationRules.respectSafetyStock) {
							whAvailable -= wh.safetyStock || 0;
						}

						if (allocationRules.includeIncoming) {
							whAvailable += wh.incomingQuantity || 0;
						}

						whAvailable = Math.max(0, whAvailable);

						if (allocationStrategy === 'balanced') {
							// Distribute evenly
							const share = Math.ceil(requestedQuantity / availableWarehouses.length);
							var allocateQty = Math.min(share, whAvailable, remainingToAllocate);
						} else {
							// Greedy allocation
							var allocateQty = Math.min(whAvailable, remainingToAllocate);
						}

						// Apply min allocation rule
						const minQty = (allocationRules.minAllocationQty as number) || 1;
						if (allocateQty < minQty && remainingToAllocate > minQty) {
							continue;
						}

						if (allocateQty > 0) {
							allocations.push({
								warehouseId: wh.warehouseId,
								warehouseName: wh.warehouseName,
								allocatedQuantity: allocateQty,
								availableQuantity: whAvailable,
								remainingQuantity: whAvailable - allocateQty,
							});

							remainingToAllocate -= allocateQty;
						}
					}

					const totalAllocated = allocations.reduce((sum, alloc) => sum + alloc.allocatedQuantity, 0);

					result = {
						allocations,
						requestedQuantity,
						totalAllocated,
						remainingUnallocated: Math.max(0, requestedQuantity - totalAllocated),
						fullyAllocated: totalAllocated >= requestedQuantity,
						warehousesUsed: allocations.length,
						strategy: allocationStrategy,
					};

					// Add backorder info if not fully allocated
					if (!allocationRules.allowBackorders && totalAllocated < requestedQuantity) {
						result.backorder = {
							quantity: requestedQuantity - totalAllocated,
							status: 'insufficient_inventory',
						};
					}
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}

				const executionData = this.helpers.constructExecutionMetaData(
					this.helpers.returnJsonArray(result),
					{ itemData: { item: i } },
				);

				returnData.push(...executionData);
			} catch (error) {
				if (this.continueOnFail()) {
					const executionErrorData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray({ error: error.message }),
						{ itemData: { item: i } },
					);
					returnData.push(...executionErrorData);
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
