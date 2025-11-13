import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

export class MultiCarrierRateShopping implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Multi-Carrier Rate Shopping',
		name: 'multiCarrierRateShopping',
		icon: 'file:rateshop.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Compare shipping rates across multiple carriers and find the best option',
		defaults: {
			name: 'Multi-Carrier Rate Shopping',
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
						name: 'Find Cheapest',
						value: 'findCheapest',
						action: 'Find the cheapest shipping option',
						description: 'Find the cheapest shipping rate from all carriers',
					},
					{
						name: 'Find Fastest',
						value: 'findFastest',
						action: 'Find the fastest shipping option',
						description: 'Find the fastest shipping option',
					},
					{
						name: 'Compare All',
						value: 'compareAll',
						action: 'Compare all shipping options',
						description: 'Return sorted rates with comparison metrics',
					},
					{
						name: 'Filter and Sort',
						value: 'filterSort',
						action: 'Filter and sort rates by criteria',
						description: 'Apply custom filters and sorting',
					},
				],
				default: 'findCheapest',
			},
			{
				displayName: 'Rates Input Field',
				name: 'ratesField',
				type: 'string',
				default: 'rates',
				description: 'The field name containing the array of rates from the shipping API',
				hint: 'If your input has rates in a field called "shipping_rates", enter that here',
			},
			{
				displayName: 'Rate Amount Field',
				name: 'rateAmountField',
				type: 'string',
				default: 'rate',
				description: 'The field name within each rate object that contains the price',
				displayOptions: {
					show: {
						operation: ['findCheapest', 'findFastest', 'compareAll', 'filterSort'],
					},
				},
			},
			{
				displayName: 'Delivery Days Field',
				name: 'deliveryDaysField',
				type: 'string',
				default: 'delivery_days',
				description: 'The field name within each rate object that contains estimated delivery days',
				displayOptions: {
					show: {
						operation: ['findFastest', 'compareAll', 'filterSort'],
					},
				},
			},
			{
				displayName: 'Carrier Field',
				name: 'carrierField',
				type: 'string',
				default: 'carrier',
				description: 'The field name within each rate object that contains the carrier name',
				displayOptions: {
					show: {
						operation: ['compareAll', 'filterSort'],
					},
				},
			},
			{
				displayName: 'Service Field',
				name: 'serviceField',
				type: 'string',
				default: 'service',
				description: 'The field name within each rate object that contains the service name',
				displayOptions: {
					show: {
						operation: ['compareAll', 'filterSort'],
					},
				},
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: {
					show: {
						operation: ['filterSort'],
					},
				},
				options: [
					{
						displayName: 'Max Price',
						name: 'maxPrice',
						type: 'number',
						default: 0,
						description: 'Maximum price to include (0 = no limit)',
					},
					{
						displayName: 'Max Delivery Days',
						name: 'maxDeliveryDays',
						type: 'number',
						default: 0,
						description: 'Maximum delivery days (0 = no limit)',
					},
					{
						displayName: 'Carriers',
						name: 'carriers',
						type: 'string',
						default: '',
						description: 'Comma-separated list of carriers to include (empty = all)',
						placeholder: 'FedEx,UPS,USPS',
					},
					{
						displayName: 'Exclude Carriers',
						name: 'excludeCarriers',
						type: 'string',
						default: '',
						description: 'Comma-separated list of carriers to exclude',
						placeholder: 'DHL',
					},
					{
						displayName: 'Service Types',
						name: 'serviceTypes',
						type: 'string',
						default: '',
						description: 'Comma-separated list of service types to include',
						placeholder: 'Ground,Express',
					},
				],
			},
			{
				displayName: 'Sort By',
				name: 'sortBy',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['filterSort', 'compareAll'],
					},
				},
				options: [
					{
						name: 'Price (Low to High)',
						value: 'price_asc',
					},
					{
						name: 'Price (High to Low)',
						value: 'price_desc',
					},
					{
						name: 'Delivery Time (Fast to Slow)',
						value: 'delivery_asc',
					},
					{
						name: 'Delivery Time (Slow to Fast)',
						value: 'delivery_desc',
					},
					{
						name: 'Best Value (Price/Day)',
						value: 'value',
					},
				],
				default: 'price_asc',
				description: 'How to sort the results',
			},
			{
				displayName: 'Add Comparison Metrics',
				name: 'addMetrics',
				type: 'boolean',
				displayOptions: {
					show: {
						operation: ['compareAll', 'filterSort'],
					},
				},
				default: true,
				description: 'Whether to add comparison metrics like savings, value score, etc.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const ratesField = this.getNodeParameter('ratesField', i) as string;
				const rateAmountField = this.getNodeParameter('rateAmountField', i) as string;

				// Get the rates array from input
				const inputData = items[i].json;
				let rates = inputData[ratesField] as IDataObject[];

				if (!rates || !Array.isArray(rates) || rates.length === 0) {
					throw new NodeOperationError(
						this.getNode(),
						`No rates found in field "${ratesField}". Please check your input data.`,
						{ itemIndex: i },
					);
				}

				// Parse rates and add numeric values
				rates = rates.map((rate) => {
					const rateAmount = parseFloat((rate[rateAmountField] as string) || '0');
					return {
						...rate,
						_numericRate: rateAmount,
					};
				});

				let result: IDataObject;

				if (operation === 'findCheapest') {
					// Find the cheapest rate
					const cheapest = rates.reduce((min, rate) => {
						return (rate._numericRate as number) < (min._numericRate as number) ? rate : min;
					});

					result = {
						selectedRate: cheapest,
						totalRatesCompared: rates.length,
						operation: 'cheapest',
					};
				} else if (operation === 'findFastest') {
					const deliveryDaysField = this.getNodeParameter('deliveryDaysField', i) as string;

					// Add numeric delivery days
					rates = rates.map((rate) => {
						const deliveryDays = parseInt((rate[deliveryDaysField] as string) || '999', 10);
						return {
							...rate,
							_numericDeliveryDays: deliveryDays,
						};
					});

					// Find the fastest rate
					const fastest = rates.reduce((min, rate) => {
						return (rate._numericDeliveryDays as number) < (min._numericDeliveryDays as number)
							? rate
							: min;
					});

					result = {
						selectedRate: fastest,
						totalRatesCompared: rates.length,
						operation: 'fastest',
					};
				} else if (operation === 'compareAll' || operation === 'filterSort') {
					const deliveryDaysField = this.getNodeParameter('deliveryDaysField', i) as string;
					const carrierField = this.getNodeParameter('carrierField', i) as string;
					const serviceField = this.getNodeParameter('serviceField', i) as string;
					const sortBy = this.getNodeParameter('sortBy', i) as string;
					const addMetrics = this.getNodeParameter('addMetrics', i) as boolean;

					// Add delivery days
					rates = rates.map((rate) => {
						const deliveryDays = parseInt((rate[deliveryDaysField] as string) || '999', 10);
						return {
							...rate,
							_numericDeliveryDays: deliveryDays,
						};
					});

					// Apply filters if filterSort operation
					if (operation === 'filterSort') {
						const filters = this.getNodeParameter('filters', i) as IDataObject;

						rates = rates.filter((rate) => {
							// Max price filter
							if (filters.maxPrice && (rate._numericRate as number) > (filters.maxPrice as number)) {
								return false;
							}

							// Max delivery days filter
							if (
								filters.maxDeliveryDays &&
								(rate._numericDeliveryDays as number) > (filters.maxDeliveryDays as number)
							) {
								return false;
							}

							// Carrier filter
							if (filters.carriers) {
								const allowedCarriers = (filters.carriers as string)
									.split(',')
									.map((c) => c.trim().toLowerCase());
								const rateCarrier = ((rate[carrierField] as string) || '').toLowerCase();
								if (!allowedCarriers.includes(rateCarrier)) {
									return false;
								}
							}

							// Exclude carriers filter
							if (filters.excludeCarriers) {
								const excludedCarriers = (filters.excludeCarriers as string)
									.split(',')
									.map((c) => c.trim().toLowerCase());
								const rateCarrier = ((rate[carrierField] as string) || '').toLowerCase();
								if (excludedCarriers.includes(rateCarrier)) {
									return false;
								}
							}

							// Service types filter
							if (filters.serviceTypes) {
								const allowedServices = (filters.serviceTypes as string)
									.split(',')
									.map((s) => s.trim().toLowerCase());
								const rateService = ((rate[serviceField] as string) || '').toLowerCase();
								const matchesService = allowedServices.some((service) =>
									rateService.includes(service),
								);
								if (!matchesService) {
									return false;
								}
							}

							return true;
						});
					}

					// Add comparison metrics
					if (addMetrics && rates.length > 0) {
						const minPrice = Math.min(...rates.map((r) => r._numericRate as number));
						const maxPrice = Math.max(...rates.map((r) => r._numericRate as number));
						const minDays = Math.min(...rates.map((r) => r._numericDeliveryDays as number));

						rates = rates.map((rate) => {
							const savings = (rate._numericRate as number) - minPrice;
							const savingsPercent =
								maxPrice > minPrice ? ((savings / (maxPrice - minPrice)) * 100).toFixed(1) : '0';
							const valueScore = (rate._numericRate as number) / (rate._numericDeliveryDays as number);
							const extraDays = (rate._numericDeliveryDays as number) - minDays;

							return {
								...rate,
								_metrics: {
									savingsVsCheapest: savings.toFixed(2),
									savingsPercent: `${savingsPercent}%`,
									valueScore: valueScore.toFixed(2),
									extraDaysVsFastest: extraDays,
									isCheapest: savings === 0,
									isFastest: extraDays === 0,
								},
							};
						});
					}

					// Sort rates
					rates.sort((a, b) => {
						switch (sortBy) {
							case 'price_asc':
								return (a._numericRate as number) - (b._numericRate as number);
							case 'price_desc':
								return (b._numericRate as number) - (a._numericRate as number);
							case 'delivery_asc':
								return (a._numericDeliveryDays as number) - (b._numericDeliveryDays as number);
							case 'delivery_desc':
								return (b._numericDeliveryDays as number) - (a._numericDeliveryDays as number);
							case 'value':
								const valueA = (a._numericRate as number) / (a._numericDeliveryDays as number);
								const valueB = (b._numericRate as number) / (b._numericDeliveryDays as number);
								return valueA - valueB;
							default:
								return 0;
						}
					});

					result = {
						rates,
						totalRatesCompared: rates.length,
						cheapestRate: rates.reduce((min, rate) =>
							(rate._numericRate as number) < (min._numericRate as number) ? rate : min,
						),
						fastestRate: rates.reduce((min, rate) =>
							(rate._numericDeliveryDays as number) < (min._numericDeliveryDays as number)
								? rate
								: min,
						),
						operation: operation,
						sortedBy: sortBy,
					};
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
