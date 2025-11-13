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

export async function easyPostApiRequest(
	this: IHookFunctions | IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	body: any = {},
	qs: IDataObject = {},
	uri?: string,
	option: IDataObject = {},
): Promise<any> {
	const credentials = await this.getCredentials<{ apiKey: string }>('easyPostApi');

	const authString = Buffer.from(`${credentials.apiKey}:`).toString('base64');

	let options: IRequestOptions = {
		headers: {
			'Authorization': `Basic ${authString}`,
			'Content-Type': 'application/json',
		},
		method,
		qs,
		body,
		uri: uri || `https://api.easypost.com/v2${path}`,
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

export async function validateCredentials(
	this: ICredentialTestFunctions,
	decryptedCredentials: ICredentialDataDecryptedObject,
): Promise<any> {
	const credentials = decryptedCredentials;

	const { apiKey } = credentials as {
		apiKey: string;
	};

	const authString = Buffer.from(`${apiKey}:`).toString('base64');

	const options: IRequestOptions = {
		headers: {
			'Authorization': `Basic ${authString}`,
			'Content-Type': 'application/json',
		},
		method: 'GET',
		uri: 'https://api.easypost.com/v2/addresses',
		json: true,
	};

	return await this.helpers.request(options);
}
