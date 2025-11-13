import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export class ShipStationApi implements ICredentialType {
	name = 'shipStationApi';

	displayName = 'ShipStation API';

	documentationUrl = 'shipstation';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your ShipStation API Key',
		},
		{
			displayName: 'API Secret',
			name: 'apiSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your ShipStation API Secret',
		},
	];
}
