import type {
	ICredentialDataDecryptedObject,
	ICredentialTestFunctions,
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	IRequestOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export async function shipStationApiRequest(
	this: IHookFunctions | IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	body: any = {},
	qs: IDataObject = {},
	uri?: string,
	option: IDataObject = {},
): Promise<any> {
	const credentials = await this.getCredentials<{ apiKey: string; apiSecret: string }>('shipStationApi');

	const authString = Buffer.from(`${credentials.apiKey}:${credentials.apiSecret}`).toString('base64');

	let options: IRequestOptions = {
		headers: {
			'Authorization': `Basic ${authString}`,
			'Content-Type': 'application/json',
		},
		method,
		qs,
		body,
		uri: uri || `https://ssapi.shipstation.com${path}`,
		json: true,
	};
	options = Object.assign({}, options, option);

	if (Object.keys(options.body as IDataObject).length === 0) {
		delete options.body;
	}

	try {
		return await this.helpers.request(options);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

export async function shipStationApiRequestAllItems(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	propertyName: string,
	method: IHttpRequestMethods,
	endpoint: string,
	body: any = {},
	query: IDataObject = {},
): Promise<any> {
	const returnData: IDataObject[] = [];

	let responseData;
	query.pageSize = 500;
	query.page = 1;

	do {
		responseData = await shipStationApiRequest.call(this, method, endpoint, body, query);
		query.page = (query.page as number) + 1;
		returnData.push.apply(returnData, responseData[propertyName] as IDataObject[]);
	} while (
		responseData[propertyName] &&
		responseData[propertyName].length !== 0
	);

	return returnData;
}

export async function validateCredentials(
	this: ICredentialTestFunctions,
	decryptedCredentials: ICredentialDataDecryptedObject,
): Promise<any> {
	const credentials = decryptedCredentials;

	const { apiKey, apiSecret } = credentials as {
		apiKey: string;
		apiSecret: string;
	};

	const authString = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');

	const options: IRequestOptions = {
		headers: {
			'Authorization': `Basic ${authString}`,
			'Content-Type': 'application/json',
		},
		method: 'GET',
		uri: 'https://ssapi.shipstation.com/stores',
		json: true,
	};

	return await this.helpers.request(options);
}
