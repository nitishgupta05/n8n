import type {
	IExecuteFunctions,
	ICredentialDataDecryptedObject,
	ICredentialsDecrypted,
	ICredentialTestFunctions,
	IDataObject,
	INodeCredentialTestResult,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { shipStationApiRequest, shipStationApiRequestAllItems, validateCredentials } from './GenericFunctions';

export class ShipStation implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ShipStation',
		name: 'shipStation',
		icon: 'file:shipstation.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: '3PL integration for orders, shipments, and stores',
		defaults: {
			name: 'ShipStation',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'shipStationApi',
				required: true,
				testedBy: 'shipStationApiCredentialTest',
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Order',
						value: 'order',
					},
					{
						name: 'Shipment',
						value: 'shipment',
					},
					{
						name: 'Store',
						value: 'store',
					},
				],
				default: 'shipment',
			},
			// SHIPMENT OPERATIONS
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['shipment'],
					},
				},
				options: [
					{
						name: 'Create',
						value: 'create',
						action: 'Create a shipment',
						description: 'Create a new shipment',
					},
					{
						name: 'Get Rates',
						value: 'getRates',
						action: 'Get shipping rates',
						description: 'Get shipping rates for a shipment',
					},
					{
						name: 'Generate Label',
						value: 'generateLabel',
						action: 'Generate shipping label',
						description: 'Generate a shipping label',
					},
					{
						name: 'Track Package',
						value: 'track',
						action: 'Track a package',
						description: 'Track a package by tracking number',
					},
				],
				default: 'create',
			},
			// ORDER OPERATIONS
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['order'],
					},
				},
				options: [
					{
						name: 'Create',
						value: 'create',
						action: 'Create an order',
						description: 'Create a new order',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get an order',
						description: 'Get an order by ID',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many orders',
						description: 'Get many orders',
					},
					{
						name: 'Update',
						value: 'update',
						action: 'Update an order',
						description: 'Update an order',
					},
					{
						name: 'Delete',
						value: 'delete',
						action: 'Delete an order',
						description: 'Delete an order',
					},
				],
				default: 'create',
			},
			// STORE OPERATIONS
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['store'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a store',
						description: 'Get a store by ID',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many stores',
						description: 'Get all stores',
					},
				],
				default: 'getAll',
			},
			// SHIPMENT FIELDS - Create
			{
				displayName: 'Carrier Code',
				name: 'carrierCode',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: 'fedex',
				description: 'Carrier code (e.g., fedex, ups, usps, stamps_com)',
			},
			{
				displayName: 'Service Code',
				name: 'serviceCode',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'generateLabel'],
					},
				},
				default: '',
				description: 'Service code for the carrier',
			},
			{
				displayName: 'Package Code',
				name: 'packageCode',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: 'package',
				description: 'Package type code',
			},
			{
				displayName: 'Ship From',
				name: 'shipFrom',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: '{\n  "name": "",\n  "street1": "",\n  "city": "",\n  "state": "",\n  "postalCode": "",\n  "country": "US"\n}',
				description: 'Origin address (JSON format)',
			},
			{
				displayName: 'Ship To',
				name: 'shipTo',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: '{\n  "name": "",\n  "street1": "",\n  "city": "",\n  "state": "",\n  "postalCode": "",\n  "country": "US"\n}',
				description: 'Destination address (JSON format)',
			},
			{
				displayName: 'Weight',
				name: 'weight',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: '{\n  "value": 1,\n  "units": "ounces"\n}',
				description: 'Package weight (JSON format with value and units)',
			},
			{
				displayName: 'Dimensions',
				name: 'dimensions',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create', 'getRates', 'generateLabel'],
					},
				},
				default: '{\n  "length": 10,\n  "width": 10,\n  "height": 10,\n  "units": "inches"\n}',
				description: 'Package dimensions (JSON format)',
			},
			// Track Package
			{
				displayName: 'Carrier Code',
				name: 'trackCarrierCode',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['track'],
					},
				},
				default: '',
				description: 'Carrier code for tracking',
			},
			{
				displayName: 'Tracking Number',
				name: 'trackingNumber',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['track'],
					},
				},
				default: '',
				description: 'Tracking number to look up',
			},
			// ORDER FIELDS
			{
				displayName: 'Order ID',
				name: 'orderId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['get', 'update', 'delete'],
					},
				},
				default: '',
				required: true,
				description: 'The order ID',
			},
			{
				displayName: 'Order Number',
				name: 'orderNumber',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['create'],
					},
				},
				default: '',
				required: true,
				description: 'The order number',
			},
			{
				displayName: 'Order Date',
				name: 'orderDate',
				type: 'dateTime',
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['create'],
					},
				},
				default: '',
				required: true,
				description: 'The order date',
			},
			{
				displayName: 'Order Status',
				name: 'orderStatus',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['create', 'update'],
					},
				},
				options: [
					{
						name: 'Awaiting Payment',
						value: 'awaiting_payment',
					},
					{
						name: 'Awaiting Shipment',
						value: 'awaiting_shipment',
					},
					{
						name: 'Shipped',
						value: 'shipped',
					},
					{
						name: 'On Hold',
						value: 'on_hold',
					},
					{
						name: 'Cancelled',
						value: 'cancelled',
					},
				],
				default: 'awaiting_shipment',
				description: 'The order status',
			},
			{
				displayName: 'Customer Email',
				name: 'customerEmail',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['create'],
					},
				},
				default: '',
				description: 'Customer email address',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['order'],
						operation: ['create', 'update'],
					},
				},
				options: [
					{
						displayName: 'Customer Notes',
						name: 'customerNotes',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Internal Notes',
						name: 'internalNotes',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Gift Message',
						name: 'giftMessage',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Bill To',
						name: 'billTo',
						type: 'json',
						default: '{}',
						description: 'Billing address',
					},
					{
						displayName: 'Ship To',
						name: 'shipTo',
						type: 'json',
						default: '{}',
						description: 'Shipping address',
					},
					{
						displayName: 'Items',
						name: 'items',
						type: 'json',
						default: '[]',
						description: 'Order items array',
					},
				],
			},
			// STORE FIELDS
			{
				displayName: 'Store ID',
				name: 'storeId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['store'],
						operation: ['get'],
					},
				},
				default: '',
				required: true,
				description: 'The store ID',
			},
			// Options for getAll operations
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				displayOptions: {
					show: {
						resource: ['order', 'store'],
						operation: ['getAll'],
					},
				},
				default: false,
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				displayOptions: {
					show: {
						resource: ['order', 'store'],
						operation: ['getAll'],
						returnAll: [false],
					},
				},
				typeOptions: {
					minValue: 1,
					maxValue: 500,
				},
				default: 100,
				description: 'Max number of results to return',
			},
		],
	};

	methods = {
		credentialTest: {
			async shipStationApiCredentialTest(
				this: ICredentialTestFunctions,
				credential: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				try {
					await validateCredentials.call(this, credential.data as ICredentialDataDecryptedObject);
				} catch (error) {
					if (error.statusCode === 401) {
						return {
							status: 'Error',
							message: 'The API credentials included in the request are invalid',
						};
					}
					return {
						status: 'Error',
						message: error.message,
					};
				}

				return {
					status: 'OK',
					message: 'Connection successful!',
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: IDataObject[] = [];
		let responseData;
		const resource = this.getNodeParameter('resource', 0);
		const operation = this.getNodeParameter('operation', 0);

		for (let i = 0; i < items.length; i++) {
			try {
				if (resource === 'shipment') {
					if (operation === 'create') {
						const carrierCode = this.getNodeParameter('carrierCode', i) as string;
						const serviceCode = this.getNodeParameter('serviceCode', i) as string;
						const packageCode = this.getNodeParameter('packageCode', i) as string;
						const shipFrom = JSON.parse(this.getNodeParameter('shipFrom', i) as string);
						const shipTo = JSON.parse(this.getNodeParameter('shipTo', i) as string);
						const weight = JSON.parse(this.getNodeParameter('weight', i) as string);
						const dimensions = JSON.parse(this.getNodeParameter('dimensions', i) as string);

						const body = {
							carrierCode,
							serviceCode,
							packageCode,
							shipFrom,
							shipTo,
							weight,
							dimensions,
						};

						responseData = await shipStationApiRequest.call(this, 'POST', '/shipments/createlabel', body);
					}

					if (operation === 'getRates') {
						const carrierCode = this.getNodeParameter('carrierCode', i) as string;
						const packageCode = this.getNodeParameter('packageCode', i) as string;
						const shipFrom = JSON.parse(this.getNodeParameter('shipFrom', i) as string);
						const shipTo = JSON.parse(this.getNodeParameter('shipTo', i) as string);
						const weight = JSON.parse(this.getNodeParameter('weight', i) as string);
						const dimensions = JSON.parse(this.getNodeParameter('dimensions', i) as string);

						const body = {
							carrierCode,
							packageCode,
							fromPostalCode: shipFrom.postalCode,
							toState: shipTo.state,
							toCountry: shipTo.country,
							toPostalCode: shipTo.postalCode,
							toCity: shipTo.city,
							weight,
							dimensions,
						};

						responseData = await shipStationApiRequest.call(this, 'POST', '/shipments/getrates', body);
					}

					if (operation === 'generateLabel') {
						const carrierCode = this.getNodeParameter('carrierCode', i) as string;
						const serviceCode = this.getNodeParameter('serviceCode', i) as string;
						const packageCode = this.getNodeParameter('packageCode', i) as string;
						const shipFrom = JSON.parse(this.getNodeParameter('shipFrom', i) as string);
						const shipTo = JSON.parse(this.getNodeParameter('shipTo', i) as string);
						const weight = JSON.parse(this.getNodeParameter('weight', i) as string);
						const dimensions = JSON.parse(this.getNodeParameter('dimensions', i) as string);

						const body = {
							carrierCode,
							serviceCode,
							packageCode,
							shipFrom,
							shipTo,
							weight,
							dimensions,
							testLabel: false,
						};

						responseData = await shipStationApiRequest.call(this, 'POST', '/shipments/createlabel', body);
					}

					if (operation === 'track') {
						const carrierCode = this.getNodeParameter('trackCarrierCode', i) as string;
						const trackingNumber = this.getNodeParameter('trackingNumber', i) as string;

						responseData = await shipStationApiRequest.call(
							this,
							'GET',
							`/shipments?carrierCode=${carrierCode}&trackingNumber=${trackingNumber}`,
						);
					}
				}

				if (resource === 'order') {
					if (operation === 'create') {
						const orderNumber = this.getNodeParameter('orderNumber', i) as string;
						const orderDate = this.getNodeParameter('orderDate', i) as string;
						const orderStatus = this.getNodeParameter('orderStatus', i) as string;
						const customerEmail = this.getNodeParameter('customerEmail', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i);

						const body: IDataObject = {
							orderNumber,
							orderDate,
							orderStatus,
							customerEmail,
						};

						if (additionalFields.customerNotes) {
							body.customerNotes = additionalFields.customerNotes;
						}
						if (additionalFields.internalNotes) {
							body.internalNotes = additionalFields.internalNotes;
						}
						if (additionalFields.giftMessage) {
							body.giftMessage = additionalFields.giftMessage;
						}
						if (additionalFields.billTo) {
							body.billTo = JSON.parse(additionalFields.billTo as string);
						}
						if (additionalFields.shipTo) {
							body.shipTo = JSON.parse(additionalFields.shipTo as string);
						}
						if (additionalFields.items) {
							body.items = JSON.parse(additionalFields.items as string);
						}

						responseData = await shipStationApiRequest.call(this, 'POST', '/orders/createorder', body);
					}

					if (operation === 'get') {
						const orderId = this.getNodeParameter('orderId', i) as string;
						responseData = await shipStationApiRequest.call(this, 'GET', `/orders/${orderId}`);
					}

					if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i);

						if (returnAll) {
							responseData = await shipStationApiRequestAllItems.call(
								this,
								'orders',
								'GET',
								'/orders',
							);
						} else {
							const limit = this.getNodeParameter('limit', i);
							const response = await shipStationApiRequest.call(
								this,
								'GET',
								'/orders',
								{},
								{ pageSize: limit },
							);
							responseData = response.orders;
						}
					}

					if (operation === 'update') {
						const orderId = this.getNodeParameter('orderId', i) as string;
						const orderStatus = this.getNodeParameter('orderStatus', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i);

						const body: IDataObject = {
							orderId,
							orderStatus,
						};

						if (additionalFields.customerNotes) {
							body.customerNotes = additionalFields.customerNotes;
						}
						if (additionalFields.internalNotes) {
							body.internalNotes = additionalFields.internalNotes;
						}
						if (additionalFields.shipTo) {
							body.shipTo = JSON.parse(additionalFields.shipTo as string);
						}

						responseData = await shipStationApiRequest.call(this, 'POST', '/orders/createorder', body);
					}

					if (operation === 'delete') {
						const orderId = this.getNodeParameter('orderId', i) as string;
						responseData = await shipStationApiRequest.call(this, 'DELETE', `/orders/${orderId}`);
						responseData = { success: true };
					}
				}

				if (resource === 'store') {
					if (operation === 'get') {
						const storeId = this.getNodeParameter('storeId', i) as string;
						responseData = await shipStationApiRequest.call(this, 'GET', `/stores/${storeId}`);
					}

					if (operation === 'getAll') {
						responseData = await shipStationApiRequest.call(this, 'GET', '/stores');
					}
				}

				if (Array.isArray(responseData)) {
					returnData.push.apply(returnData, responseData as IDataObject[]);
				} else {
					returnData.push(responseData as IDataObject);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ error: error.message });
					continue;
				}
				throw error;
			}
		}

		return [this.helpers.returnJsonArray(returnData)];
	}
}
