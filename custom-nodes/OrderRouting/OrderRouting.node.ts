import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

interface Warehouse {
	id: string;
	name: string;
	location?: {
		city?: string;
		state?: string;
		zip?: string;
		country?: string;
		lat?: number;
		lon?: number;
	};
	capabilities?: string[];
	priority?: number;
	shippingCost?: number;
	processingTime?: number;
	inventoryCount?: number;
	capacity?: number;
	currentLoad?: number;
}

interface RoutingRule {
	type: string;
	condition?: string;
	value?: any;
	weight?: number;
}

interface ScoringResult {
	warehouseId: string;
	warehouseName: string;
	totalScore: number;
	scores: {
		[key: string]: number;
	};
	reasons: string[];
	rank: number;
}

export class OrderRouting implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Order Routing',
		name: 'orderRouting',
		icon: 'file:routing.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Intelligent order routing with rule-based engine and warehouse scoring',
		defaults: {
			name: 'Order Routing',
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
						name: 'Route Order',
						value: 'routeOrder',
						action: 'Route an order to best warehouse',
						description: 'Select the best warehouse for an order using routing rules',
					},
					{
						name: 'Score Warehouses',
						value: 'scoreWarehouses',
						action: 'Score all warehouses for an order',
						description: 'Calculate scores for all warehouses and return ranked list',
					},
					{
						name: 'Apply Rules',
						value: 'applyRules',
						action: 'Apply custom routing rules',
						description: 'Filter warehouses based on custom business rules',
					},
				],
				default: 'routeOrder',
			},
			{
				displayName: 'Warehouses Field',
				name: 'warehousesField',
				type: 'string',
				default: 'warehouses',
				description: 'Field name containing array of warehouses',
			},
			{
				displayName: 'Order Data Field',
				name: 'orderField',
				type: 'string',
				default: 'order',
				description: 'Field name containing order information',
			},
			{
				displayName: 'Routing Strategy',
				name: 'routingStrategy',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['routeOrder', 'scoreWarehouses'],
					},
				},
				options: [
					{
						name: 'Lowest Cost',
						value: 'lowestCost',
						description: 'Route to warehouse with lowest fulfillment cost',
					},
					{
						name: 'Fastest Delivery',
						value: 'fastestDelivery',
						description: 'Route to warehouse with shortest delivery time',
					},
					{
						name: 'Nearest Location',
						value: 'nearestLocation',
						description: 'Route to geographically closest warehouse',
					},
					{
						name: 'Highest Priority',
						value: 'highestPriority',
						description: 'Route based on warehouse priority scores',
					},
					{
						name: 'Best Capacity',
						value: 'bestCapacity',
						description: 'Route to warehouse with most available capacity',
					},
					{
						name: 'Weighted Score',
						value: 'weightedScore',
						description: 'Use weighted scoring across multiple factors',
					},
					{
						name: 'Round Robin',
						value: 'roundRobin',
						description: 'Distribute orders evenly across warehouses',
					},
				],
				default: 'weightedScore',
			},
			{
				displayName: 'Scoring Weights',
				name: 'scoringWeights',
				type: 'collection',
				placeholder: 'Add Weight',
				default: {},
				displayOptions: {
					show: {
						operation: ['routeOrder', 'scoreWarehouses'],
						routingStrategy: ['weightedScore'],
					},
				},
				options: [
					{
						displayName: 'Cost Weight',
						name: 'costWeight',
						type: 'number',
						default: 30,
						description: 'Weight for cost factor (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
					{
						displayName: 'Speed Weight',
						name: 'speedWeight',
						type: 'number',
						default: 25,
						description: 'Weight for delivery speed (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
					{
						displayName: 'Distance Weight',
						name: 'distanceWeight',
						type: 'number',
						default: 20,
						description: 'Weight for geographic proximity (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
					{
						displayName: 'Capacity Weight',
						name: 'capacityWeight',
						type: 'number',
						default: 15,
						description: 'Weight for warehouse capacity (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
					{
						displayName: 'Priority Weight',
						name: 'priorityWeight',
						type: 'number',
						default: 10,
						description: 'Weight for warehouse priority (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
				],
			},
			{
				displayName: 'Routing Rules',
				name: 'routingRules',
				type: 'collection',
				placeholder: 'Add Rule',
				default: {},
				options: [
					{
						displayName: 'Required Capabilities',
						name: 'requiredCapabilities',
						type: 'string',
						default: '',
						description: 'Comma-separated list of required warehouse capabilities',
						placeholder: 'cold_storage,hazmat,gift_wrap',
					},
					{
						displayName: 'Excluded Warehouses',
						name: 'excludedWarehouses',
						type: 'string',
						default: '',
						description: 'Comma-separated list of warehouse IDs to exclude',
					},
					{
						displayName: 'Preferred Warehouses',
						name: 'preferredWarehouses',
						type: 'string',
						default: '',
						description: 'Comma-separated list of preferred warehouse IDs',
					},
					{
						displayName: 'Max Distance (miles)',
						name: 'maxDistance',
						type: 'number',
						default: 0,
						description: 'Maximum distance in miles (0 = unlimited)',
					},
					{
						displayName: 'Min Capacity Percentage',
						name: 'minCapacityPercent',
						type: 'number',
						default: 0,
						description: 'Minimum available capacity percentage (0-100)',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
					},
					{
						displayName: 'Max Processing Time (hours)',
						name: 'maxProcessingTime',
						type: 'number',
						default: 0,
						description: 'Maximum processing time in hours (0 = unlimited)',
					},
					{
						displayName: 'Same State Only',
						name: 'sameStateOnly',
						type: 'boolean',
						default: false,
						description: 'Whether to only route to warehouses in the same state as destination',
					},
					{
						displayName: 'Same Country Only',
						name: 'sameCountryOnly',
						type: 'boolean',
						default: false,
						description: 'Whether to only route to warehouses in the same country as destination',
					},
				],
			},
			{
				displayName: 'Destination Address',
				name: 'destinationAddress',
				type: 'json',
				displayOptions: {
					show: {
						operation: ['routeOrder', 'scoreWarehouses'],
						routingStrategy: ['nearestLocation', 'fastestDelivery', 'weightedScore'],
					},
				},
				default: '{\n  "city": "",\n  "state": "",\n  "zip": "",\n  "country": "US"\n}',
				description: 'Destination address for the order',
			},
			{
				displayName: 'Custom Rules (JSON)',
				name: 'customRules',
				type: 'json',
				displayOptions: {
					show: {
						operation: ['applyRules'],
					},
				},
				default: '[\n  {\n    "type": "capability",\n    "value": "cold_storage",\n    "required": true\n  }\n]',
				description: 'Custom routing rules in JSON format',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const warehousesField = this.getNodeParameter('warehousesField', i) as string;

				const inputData = items[i].json;
				let warehouses = inputData[warehousesField] as Warehouse[];

				if (!warehouses || !Array.isArray(warehouses) || warehouses.length === 0) {
					throw new NodeOperationError(
						this.getNode(),
						`No warehouses found in field "${warehousesField}"`,
						{ itemIndex: i },
					);
				}

				let result: IDataObject;

				if (operation === 'applyRules') {
					const customRules = JSON.parse(this.getNodeParameter('customRules', i) as string);

					let filteredWarehouses = warehouses;

					for (const rule of customRules) {
						filteredWarehouses = filteredWarehouses.filter((wh) => {
							if (rule.type === 'capability' && rule.required) {
								return wh.capabilities?.includes(rule.value);
							}
							if (rule.type === 'minPriority') {
								return (wh.priority || 0) >= rule.value;
							}
							if (rule.type === 'maxCost') {
								return (wh.shippingCost || 0) <= rule.value;
							}
							return true;
						});
					}

					result = {
						warehouses: filteredWarehouses,
						totalWarehouses: warehouses.length,
						qualifiedWarehouses: filteredWarehouses.length,
						rulesApplied: customRules.length,
					};
				} else if (operation === 'routeOrder' || operation === 'scoreWarehouses') {
					const routingStrategy = this.getNodeParameter('routingStrategy', i) as string;
					const routingRules = this.getNodeParameter('routingRules', i) as IDataObject;

					// Apply filtering rules
					let eligibleWarehouses = warehouses.filter((wh) => {
						// Excluded warehouses
						if (routingRules.excludedWarehouses) {
							const excluded = (routingRules.excludedWarehouses as string)
								.split(',')
								.map((id) => id.trim());
							if (excluded.includes(wh.id)) {
								return false;
							}
						}

						// Required capabilities
						if (routingRules.requiredCapabilities) {
							const required = (routingRules.requiredCapabilities as string)
								.split(',')
								.map((cap) => cap.trim());
							const hasAll = required.every((cap) => wh.capabilities?.includes(cap));
							if (!hasAll) {
								return false;
							}
						}

						// Min capacity
						if (routingRules.minCapacityPercent) {
							const capacity = wh.capacity || 100;
							const currentLoad = wh.currentLoad || 0;
							const availablePercent = ((capacity - currentLoad) / capacity) * 100;
							if (availablePercent < (routingRules.minCapacityPercent as number)) {
								return false;
							}
						}

						// Max processing time
						if (routingRules.maxProcessingTime) {
							if ((wh.processingTime || 0) > (routingRules.maxProcessingTime as number)) {
								return false;
							}
						}

						return true;
					});

					if (eligibleWarehouses.length === 0) {
						throw new NodeOperationError(
							this.getNode(),
							'No warehouses meet the routing criteria',
							{ itemIndex: i },
						);
					}

					// Score warehouses
					const scoredWarehouses: ScoringResult[] = eligibleWarehouses.map((wh) => {
						const scores: { [key: string]: number } = {};
						const reasons: string[] = [];

						// Cost score (inverse - lower cost = higher score)
						const costs = eligibleWarehouses.map((w) => w.shippingCost || 0);
						const maxCost = Math.max(...costs);
						const minCost = Math.min(...costs);
						if (maxCost > minCost) {
							scores.cost =
								100 - ((wh.shippingCost || 0) - minCost) / (maxCost - minCost) * 100;
						} else {
							scores.cost = 100;
						}

						// Priority score
						scores.priority = (wh.priority || 50);
						if (wh.priority && wh.priority > 70) {
							reasons.push('High priority warehouse');
						}

						// Capacity score
						if (wh.capacity) {
							const availablePercent = ((wh.capacity - (wh.currentLoad || 0)) / wh.capacity) * 100;
							scores.capacity = availablePercent;
							if (availablePercent > 80) {
								reasons.push('High available capacity');
							}
						} else {
							scores.capacity = 100;
						}

						// Speed score (inverse processing time)
						const times = eligibleWarehouses.map((w) => w.processingTime || 1);
						const maxTime = Math.max(...times);
						const minTime = Math.min(...times);
						if (maxTime > minTime) {
							scores.speed =
								100 - ((wh.processingTime || 1) - minTime) / (maxTime - minTime) * 100;
						} else {
							scores.speed = 100;
						}

						// Preferred warehouse bonus
						if (routingRules.preferredWarehouses) {
							const preferred = (routingRules.preferredWarehouses as string)
								.split(',')
								.map((id) => id.trim());
							if (preferred.includes(wh.id)) {
								scores.preferred = 100;
								reasons.push('Preferred warehouse');
							} else {
								scores.preferred = 0;
							}
						}

						// Calculate total score based on strategy
						let totalScore = 0;

						if (routingStrategy === 'weightedScore') {
							const weights = this.getNodeParameter('scoringWeights', i) as IDataObject;
							const costWeight = (weights.costWeight as number) || 30;
							const speedWeight = (weights.speedWeight as number) || 25;
							const capacityWeight = (weights.capacityWeight as number) || 15;
							const priorityWeight = (weights.priorityWeight as number) || 10;

							totalScore =
								(scores.cost * costWeight +
									scores.speed * speedWeight +
									scores.capacity * capacityWeight +
									scores.priority * priorityWeight +
									(scores.preferred || 0) * 20) /
								100;
						} else if (routingStrategy === 'lowestCost') {
							totalScore = scores.cost;
						} else if (routingStrategy === 'fastestDelivery') {
							totalScore = scores.speed;
						} else if (routingStrategy === 'highestPriority') {
							totalScore = scores.priority;
						} else if (routingStrategy === 'bestCapacity') {
							totalScore = scores.capacity;
						}

						return {
							warehouseId: wh.id,
							warehouseName: wh.name,
							totalScore,
							scores,
							reasons,
							rank: 0,
						};
					});

					// Sort by score and assign ranks
					scoredWarehouses.sort((a, b) => b.totalScore - a.totalScore);
					scoredWarehouses.forEach((sw, index) => {
						sw.rank = index + 1;
					});

					if (operation === 'routeOrder') {
						const selectedWarehouse = scoredWarehouses[0];
						const originalWarehouse = warehouses.find((w) => w.id === selectedWarehouse.warehouseId);

						result = {
							selectedWarehouse: {
								...originalWarehouse,
								score: selectedWarehouse.totalScore,
								rank: 1,
								scores: selectedWarehouse.scores,
								reasons: selectedWarehouse.reasons,
							},
							strategy: routingStrategy,
							totalWarehousesConsidered: warehouses.length,
							eligibleWarehouses: eligibleWarehouses.length,
							alternativeWarehouses: scoredWarehouses.slice(1, 4).map((sw) => ({
								warehouseId: sw.warehouseId,
								warehouseName: sw.warehouseName,
								score: sw.totalScore,
								rank: sw.rank,
							})),
						};
					} else {
						// scoreWarehouses
						result = {
							scoredWarehouses: scoredWarehouses.map((sw) => {
								const original = warehouses.find((w) => w.id === sw.warehouseId);
								return {
									...original,
									score: sw.totalScore,
									rank: sw.rank,
									scores: sw.scores,
									reasons: sw.reasons,
								};
							}),
							strategy: routingStrategy,
							totalWarehouses: warehouses.length,
							eligibleWarehouses: eligibleWarehouses.length,
							topWarehouse: scoredWarehouses[0],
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
