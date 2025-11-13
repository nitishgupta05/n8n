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
import { NodeConnectionTypes } from 'n8n-workflow';

import { easyPostApiRequest, validateCredentials } from './GenericFunctions';

export class EasyPost implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'EasyPost',
		name: 'easyPost',
		icon: 'file:easypost.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Multi-carrier shipping platform for rate shopping, label creation, and tracking',
		defaults: {
			name: 'EasyPost',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'easyPostApi',
				required: true,
				testedBy: 'easyPostApiCredentialTest',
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
						name: 'Shipment',
						value: 'shipment',
					},
					{
						name: 'Tracker',
						value: 'tracker',
					},
					{
						name: 'Address',
						value: 'address',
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
						description: 'Create a shipment to get rates',
					},
					{
						name: 'Buy Label',
						value: 'buy',
						action: 'Buy a shipping label',
						description: 'Purchase a shipping label',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get a shipment',
						description: 'Retrieve a shipment by ID',
					},
					{
						name: 'Get Rates',
						value: 'getRates',
						action: 'Get shipping rates',
						description: 'Get rates for an existing shipment',
					},
				],
				default: 'create',
			},
			// TRACKER OPERATIONS
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['tracker'],
					},
				},
				options: [
					{
						name: 'Create',
						value: 'create',
						action: 'Create a tracker',
						description: 'Track a package by tracking code',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get a tracker',
						description: 'Retrieve tracker information',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many trackers',
						description: 'List all trackers',
					},
				],
				default: 'create',
			},
			// ADDRESS OPERATIONS
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['address'],
					},
				},
				options: [
					{
						name: 'Validate',
						value: 'validate',
						action: 'Validate an address',
						description: 'Validate and standardize an address',
					},
					{
						name: 'Create',
						value: 'create',
						action: 'Create an address',
						description: 'Create an address object',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get an address',
						description: 'Retrieve an address by ID',
					},
				],
				default: 'validate',
			},
			// SHIPMENT FIELDS
			{
				displayName: 'From Address',
				name: 'fromAddress',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create'],
					},
				},
				default: '{\n  "name": "Sender Name",\n  "street1": "123 Main St",\n  "city": "San Francisco",\n  "state": "CA",\n  "zip": "94105",\n  "country": "US",\n  "phone": "555-1234"\n}',
				required: true,
				description: 'Origin address (JSON format)',
			},
			{
				displayName: 'To Address',
				name: 'toAddress',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create'],
					},
				},
				default: '{\n  "name": "Recipient Name",\n  "street1": "456 Oak Ave",\n  "city": "New York",\n  "state": "NY",\n  "zip": "10001",\n  "country": "US",\n  "phone": "555-5678"\n}',
				required: true,
				description: 'Destination address (JSON format)',
			},
			{
				displayName: 'Parcel',
				name: 'parcel',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create'],
					},
				},
				default: '{\n  "length": 10,\n  "width": 8,\n  "height": 6,\n  "weight": 16\n}',
				required: true,
				description: 'Parcel dimensions and weight (dimensions in inches, weight in ounces)',
			},
			{
				displayName: 'Shipment ID',
				name: 'shipmentId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['get', 'getRates', 'buy'],
					},
				},
				default: '',
				required: true,
				description: 'The shipment ID',
			},
			{
				displayName: 'Rate ID',
				name: 'rateId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['buy'],
					},
				},
				default: '',
				required: true,
				description: 'The rate ID to purchase',
			},
			// TRACKER FIELDS
			{
				displayName: 'Tracking Code',
				name: 'trackingCode',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['tracker'],
						operation: ['create'],
					},
				},
				default: '',
				required: true,
				description: 'The tracking code to track',
			},
			{
				displayName: 'Carrier',
				name: 'carrier',
				type: 'options',
				displayOptions: {
					show: {
						resource: ['tracker'],
						operation: ['create'],
					},
				},
				options: [
					{
						name: 'USPS',
						value: 'USPS',
					},
					{
						name: 'UPS',
						value: 'UPS',
					},
					{
						name: 'FedEx',
						value: 'FedEx',
					},
					{
						name: 'DHL',
						value: 'DHLExpress',
					},
					{
						name: 'Canada Post',
						value: 'CanadaPost',
					},
				],
				default: 'USPS',
				description: 'The carrier for tracking',
			},
			{
				displayName: 'Tracker ID',
				name: 'trackerId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['tracker'],
						operation: ['get'],
					},
				},
				default: '',
				required: true,
				description: 'The tracker ID',
			},
			// ADDRESS FIELDS
			{
				displayName: 'Address',
				name: 'address',
				type: 'json',
				displayOptions: {
					show: {
						resource: ['address'],
						operation: ['validate', 'create'],
					},
				},
				default: '{\n  "street1": "123 Main St",\n  "street2": "",\n  "city": "San Francisco",\n  "state": "CA",\n  "zip": "94105",\n  "country": "US"\n}',
				required: true,
				description: 'Address to validate or create (JSON format)',
			},
			{
				displayName: 'Address ID',
				name: 'addressId',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['address'],
						operation: ['get'],
					},
				},
				default: '',
				required: true,
				description: 'The address ID',
			},
			// Additional Options
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['shipment'],
						operation: ['create'],
					},
				},
				options: [
					{
						displayName: 'Reference',
						name: 'reference',
						type: 'string',
						default: '',
						description: 'Reference ID for the shipment',
					},
					{
						displayName: 'Customs Info',
						name: 'customsInfo',
						type: 'json',
						default: '{}',
						description: 'Customs information for international shipments',
					},
				],
			},
		],
	};

	methods = {
		credentialTest: {
			async easyPostApiCredentialTest(
				this: ICredentialTestFunctions,
				credential: ICredentialsDecrypted,
			): Promise<INodeCredentialTestResult> {
				try {
					await validateCredentials.call(this, credential.data as ICredentialDataDecryptedObject);
				} catch (error) {
					if (error.statusCode === 401 || error.statusCode === 403) {
						return {
							status: 'Error',
							message: 'The API Key included in the request is invalid',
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
						const fromAddress = JSON.parse(this.getNodeParameter('fromAddress', i) as string);
						const toAddress = JSON.parse(this.getNodeParameter('toAddress', i) as string);
						const parcel = JSON.parse(this.getNodeParameter('parcel', i) as string);
						const options = this.getNodeParameter('options', i);

						const body: IDataObject = {
							shipment: {
								to_address: toAddress,
								from_address: fromAddress,
								parcel,
							},
						};

						if (options.reference) {
							(body.shipment as IDataObject).reference = options.reference;
						}
						if (options.customsInfo) {
							(body.shipment as IDataObject).customs_info = JSON.parse(options.customsInfo as string);
						}

						responseData = await easyPostApiRequest.call(this, 'POST', '/shipments', body);
					}

					if (operation === 'get') {
						const shipmentId = this.getNodeParameter('shipmentId', i) as string;
						responseData = await easyPostApiRequest.call(this, 'GET', `/shipments/${shipmentId}`);
					}

					if (operation === 'getRates') {
						const shipmentId = this.getNodeParameter('shipmentId', i) as string;
						responseData = await easyPostApiRequest.call(this, 'GET', `/shipments/${shipmentId}/rates`);
					}

					if (operation === 'buy') {
						const shipmentId = this.getNodeParameter('shipmentId', i) as string;
						const rateId = this.getNodeParameter('rateId', i) as string;

						const body = {
							rate: {
								id: rateId,
							},
						};

						responseData = await easyPostApiRequest.call(
							this,
							'POST',
							`/shipments/${shipmentId}/buy`,
							body,
						);
					}
				}

				if (resource === 'tracker') {
					if (operation === 'create') {
						const trackingCode = this.getNodeParameter('trackingCode', i) as string;
						const carrier = this.getNodeParameter('carrier', i) as string;

						const body = {
							tracker: {
								tracking_code: trackingCode,
								carrier,
							},
						};

						responseData = await easyPostApiRequest.call(this, 'POST', '/trackers', body);
					}

					if (operation === 'get') {
						const trackerId = this.getNodeParameter('trackerId', i) as string;
						responseData = await easyPostApiRequest.call(this, 'GET', `/trackers/${trackerId}`);
					}

					if (operation === 'getAll') {
						responseData = await easyPostApiRequest.call(this, 'GET', '/trackers');
					}
				}

				if (resource === 'address') {
					if (operation === 'validate') {
						const address = JSON.parse(this.getNodeParameter('address', i) as string);

						const body = {
							address: {
								verify: ['delivery'],
								...address,
							},
						};

						responseData = await easyPostApiRequest.call(this, 'POST', '/addresses', body);
					}

					if (operation === 'create') {
						const address = JSON.parse(this.getNodeParameter('address', i) as string);

						const body = {
							address,
						};

						responseData = await easyPostApiRequest.call(this, 'POST', '/addresses', body);
					}

					if (operation === 'get') {
						const addressId = this.getNodeParameter('addressId', i) as string;
						responseData = await easyPostApiRequest.call(this, 'GET', `/addresses/${addressId}`);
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
