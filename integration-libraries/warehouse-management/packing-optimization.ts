/**
 * Packing Optimization
 * Algorithms for optimal box selection and item packing
 */

import { BoxRecommendation, InventoryItem, PackingTask } from './types';

export interface BoxType {
  boxId: string;
  name: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  maxWeight: number;
  emptyWeight: number;
  cost: number;
  material?: string;
}

export interface PackedItem {
  sku: string;
  quantity: number;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  weight: number;
  placement?: {
    x: number;
    y: number;
    z: number;
    orientation: 'length' | 'width' | 'height';
  };
}

/**
 * Packing Optimization Service
 */
export class PackingOptimizationService {
  private availableBoxes: BoxType[];

  constructor(availableBoxes: BoxType[]) {
    this.availableBoxes = availableBoxes.sort((a, b) => {
      // Sort by volume
      const volA = a.dimensions.length * a.dimensions.width * a.dimensions.height;
      const volB = b.dimensions.length * b.dimensions.width * b.dimensions.height;
      return volA - volB;
    });
  }

  /**
   * Recommend optimal box for items
   */
  recommendBox(items: InventoryItem[]): BoxRecommendation | null {
    // Calculate total dimensions and weight
    const totalWeight = items.reduce((sum, item) => sum + item.weight * item.quantity, 0);

    // Try to pack in smallest suitable box
    for (const box of this.availableBoxes) {
      if (totalWeight > box.maxWeight) {
        continue;
      }

      const packingResult = this.packItems(items, box);

      if (packingResult.success) {
        return {
          boxType: box.boxId,
          dimensions: box.dimensions,
          weight: totalWeight + box.emptyWeight,
          utilization: packingResult.utilization,
          items: packingResult.items.map(item => ({
            sku: item.sku,
            quantity: item.quantity,
            placement: item.placement ? this.formatPlacement(item.placement) : undefined,
          })),
        };
      }
    }

    return null; // No suitable box found
  }

  /**
   * Pack items into box using 3D bin packing algorithm
   * @private
   */
  private packItems(
    items: InventoryItem[],
    box: BoxType
  ): {
    success: boolean;
    utilization: number;
    items: PackedItem[];
  } {
    const boxVolume =
      box.dimensions.length * box.dimensions.width * box.dimensions.height;

    const packedItems: PackedItem[] = [];
    const spaces: Array<{
      x: number;
      y: number;
      z: number;
      length: number;
      width: number;
      height: number;
    }> = [
      {
        x: 0,
        y: 0,
        z: 0,
        length: box.dimensions.length,
        width: box.dimensions.width,
        height: box.dimensions.height,
      },
    ];

    // Flatten items with quantities
    const itemsToPack: PackedItem[] = [];
    for (const item of items) {
      for (let i = 0; i < item.quantity; i++) {
        itemsToPack.push({
          sku: item.sku,
          quantity: 1,
          dimensions: item.dimensions || { length: 0, width: 0, height: 0 },
          weight: item.weight,
        });
      }
    }

    // Sort items by volume (largest first)
    itemsToPack.sort((a, b) => {
      const volA = a.dimensions.length * a.dimensions.width * a.dimensions.height;
      const volB = b.dimensions.length * b.dimensions.width * b.dimensions.height;
      return volB - volA;
    });

    // Try to pack each item
    for (const item of itemsToPack) {
      let packed = false;

      for (let i = 0; i < spaces.length; i++) {
        const space = spaces[i];

        // Try different orientations
        const orientations = this.getOrientations(item.dimensions);

        for (const orientation of orientations) {
          if (this.fitsInSpace(orientation, space)) {
            // Pack item
            item.placement = {
              x: space.x,
              y: space.y,
              z: space.z,
              orientation: orientation.orientation,
            };

            packedItems.push(item);

            // Split remaining space
            this.splitSpace(spaces, i, orientation, space);

            packed = true;
            break;
          }
        }

        if (packed) break;
      }

      if (!packed) {
        // Item doesn't fit
        return {
          success: false,
          utilization: 0,
          items: [],
        };
      }
    }

    // Calculate utilization
    const packedVolume = itemsToPack.reduce((sum, item) => {
      return (
        sum +
        item.dimensions.length * item.dimensions.width * item.dimensions.height
      );
    }, 0);

    const utilization = (packedVolume / boxVolume) * 100;

    return {
      success: true,
      utilization: Math.round(utilization * 100) / 100,
      items: packedItems,
    };
  }

  /**
   * Get possible orientations for item
   * @private
   */
  private getOrientations(dimensions: {
    length: number;
    width: number;
    height: number;
  }): Array<{
    length: number;
    width: number;
    height: number;
    orientation: 'length' | 'width' | 'height';
  }> {
    return [
      { ...dimensions, orientation: 'length' as const },
      {
        length: dimensions.width,
        width: dimensions.height,
        height: dimensions.length,
        orientation: 'width' as const,
      },
      {
        length: dimensions.height,
        width: dimensions.length,
        height: dimensions.width,
        orientation: 'height' as const,
      },
    ];
  }

  /**
   * Check if item fits in space
   * @private
   */
  private fitsInSpace(
    item: { length: number; width: number; height: number },
    space: { length: number; width: number; height: number }
  ): boolean {
    return (
      item.length <= space.length &&
      item.width <= space.width &&
      item.height <= space.height
    );
  }

  /**
   * Split space after placing item
   * @private
   */
  private splitSpace(
    spaces: Array<{
      x: number;
      y: number;
      z: number;
      length: number;
      width: number;
      height: number;
    }>,
    index: number,
    item: { length: number; width: number; height: number },
    space: {
      x: number;
      y: number;
      z: number;
      length: number;
      width: number;
      height: number;
    }
  ): void {
    // Remove used space
    spaces.splice(index, 1);

    // Create new spaces from remaining volume
    // Right space
    if (space.length > item.length) {
      spaces.push({
        x: space.x + item.length,
        y: space.y,
        z: space.z,
        length: space.length - item.length,
        width: space.width,
        height: space.height,
      });
    }

    // Front space
    if (space.width > item.width) {
      spaces.push({
        x: space.x,
        y: space.y + item.width,
        z: space.z,
        length: item.length,
        width: space.width - item.width,
        height: space.height,
      });
    }

    // Top space
    if (space.height > item.height) {
      spaces.push({
        x: space.x,
        y: space.y,
        z: space.z + item.height,
        length: item.length,
        width: item.width,
        height: space.height - item.height,
      });
    }

    // Sort spaces by position (bottom-left-back first)
    spaces.sort((a, b) => {
      if (a.z !== b.z) return a.z - b.z;
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });
  }

  /**
   * Format placement for output
   * @private
   */
  private formatPlacement(placement: {
    x: number;
    y: number;
    z: number;
    orientation: string;
  }): string {
    return `Position(${placement.x},${placement.y},${placement.z}) Orient:${placement.orientation}`;
  }

  /**
   * Find most cost-effective box
   */
  findCostEffectiveBox(items: InventoryItem[]): BoxRecommendation | null {
    const recommendations: Array<{
      box: BoxRecommendation;
      cost: number;
      efficiency: number;
    }> = [];

    for (const boxType of this.availableBoxes) {
      const totalWeight = items.reduce(
        (sum, item) => sum + item.weight * item.quantity,
        0
      );

      if (totalWeight > boxType.maxWeight) continue;

      const packingResult = this.packItems(items, boxType);

      if (packingResult.success) {
        const efficiency = packingResult.utilization / boxType.cost;

        recommendations.push({
          box: {
            boxType: boxType.boxId,
            dimensions: boxType.dimensions,
            weight: totalWeight + boxType.emptyWeight,
            utilization: packingResult.utilization,
            items: packingResult.items.map(item => ({
              sku: item.sku,
              quantity: item.quantity,
            })),
          },
          cost: boxType.cost,
          efficiency,
        });
      }
    }

    if (recommendations.length === 0) return null;

    // Sort by efficiency (highest first)
    recommendations.sort((a, b) => b.efficiency - a.efficiency);

    return recommendations[0].box;
  }

  /**
   * Calculate if items need multiple boxes
   */
  recommendMultipleBoxes(items: InventoryItem[]): BoxRecommendation[] {
    const recommendations: BoxRecommendation[] = [];
    const remainingItems = [...items];

    while (remainingItems.length > 0) {
      const box = this.recommendBox(remainingItems);

      if (!box) {
        // Can't pack remaining items
        break;
      }

      recommendations.push(box);

      // Remove packed items
      for (const packedItem of box.items) {
        const itemIndex = remainingItems.findIndex(
          item => item.sku === packedItem.sku
        );
        if (itemIndex >= 0) {
          remainingItems[itemIndex].quantity -= packedItem.quantity;
          if (remainingItems[itemIndex].quantity <= 0) {
            remainingItems.splice(itemIndex, 1);
          }
        }
      }
    }

    return recommendations;
  }

  /**
   * Validate packing recommendation
   */
  validatePacking(
    recommendation: BoxRecommendation,
    items: InventoryItem[]
  ): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    // Check all items are included
    for (const item of items) {
      const packedQty = recommendation.items
        .filter(pi => pi.sku === item.sku)
        .reduce((sum, pi) => sum + pi.quantity, 0);

      if (packedQty < item.quantity) {
        errors.push(
          `SKU ${item.sku}: only ${packedQty} of ${item.quantity} items packed`
        );
      }
    }

    // Check weight limits
    const box = this.availableBoxes.find(b => b.boxId === recommendation.boxType);
    if (box && recommendation.weight > box.maxWeight + box.emptyWeight) {
      errors.push(`Box weight exceeds maximum: ${recommendation.weight} > ${box.maxWeight}`);
    }

    // Check utilization
    if (recommendation.utilization < 20) {
      errors.push(`Low utilization: ${recommendation.utilization}%`);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get packing statistics
   */
  getPackingStats(recommendations: BoxRecommendation[]): {
    totalBoxes: number;
    totalWeight: number;
    avgUtilization: number;
    boxTypes: Map<string, number>;
  } {
    const boxTypes = new Map<string, number>();
    let totalWeight = 0;
    let totalUtilization = 0;

    for (const rec of recommendations) {
      const count = boxTypes.get(rec.boxType) || 0;
      boxTypes.set(rec.boxType, count + 1);

      totalWeight += rec.weight;
      totalUtilization += rec.utilization;
    }

    return {
      totalBoxes: recommendations.length,
      totalWeight: Math.round(totalWeight * 100) / 100,
      avgUtilization:
        recommendations.length > 0
          ? Math.round((totalUtilization / recommendations.length) * 100) / 100
          : 0,
      boxTypes,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const packer = new PackingOptimizationService([
 *   {
 *     boxId: 'SMALL',
 *     name: 'Small Box',
 *     dimensions: { length: 10, width: 8, height: 6 },
 *     maxWeight: 10,
 *     emptyWeight: 0.5,
 *     cost: 1.50
 *   },
 *   {
 *     boxId: 'MEDIUM',
 *     name: 'Medium Box',
 *     dimensions: { length: 16, width: 12, height: 10 },
 *     maxWeight: 25,
 *     emptyWeight: 1.0,
 *     cost: 2.50
 *   },
 *   {
 *     boxId: 'LARGE',
 *     name: 'Large Box',
 *     dimensions: { length: 20, width: 16, height: 14 },
 *     maxWeight: 50,
 *     emptyWeight: 1.5,
 *     cost: 3.50
 *   }
 * ]);
 *
 * // Recommend box for order
 * const recommendation = packer.recommendBox($json.items);
 *
 * if (recommendation) {
 *   console.log(`Box: ${recommendation.boxType}`);
 *   console.log(`Weight: ${recommendation.weight} lbs`);
 *   console.log(`Utilization: ${recommendation.utilization}%`);
 * } else {
 *   console.log('No suitable box found');
 * }
 *
 * // Find most cost-effective option
 * const costEffective = packer.findCostEffectiveBox($json.items);
 *
 * // Handle items requiring multiple boxes
 * const multiBox = packer.recommendMultipleBoxes($json.items);
 * console.log(`Requires ${multiBox.length} boxes`);
 *
 * // Get statistics
 * const stats = packer.getPackingStats(multiBox);
 * console.log(`Total weight: ${stats.totalWeight} lbs`);
 * console.log(`Avg utilization: ${stats.avgUtilization}%`);
 *
 * return { recommendation, multiBox, stats };
 */
